// The voice assistant's "brain". It takes one sentence (plus what is on the screen), works out
// what the person wants, runs the real search / OPD / booking logic, and returns:
//   - a short reply to show and speak, and
//   - a list of safe screen actions (checked by navigationService.js).
import { randomUUID } from 'node:crypto';
import { API_KEY_NOT_SET, config } from '../config/env.js';
import { EMERGENCY_NUMBERS, SPECIALTY_TIPS, SPOKEN_SUMMARY } from '../data/guidance.js';
import { CONVERSATION_TTL_MS, MAX_TURNS } from '../models/Conversation.js';
import { Conversation } from '../models/index.js';
import { HttpError } from '../utils/errors.js';
import { isValidDateString, nowInIST, toMinutes } from '../utils/time.js';
import { cancelAppointment, countUpcoming, getAppointment, upcomingAppointments } from './appointmentService.js';
import { geocode } from './geocodeService.js';
import { findHospitalDoc, isRealHospital, phoneOf, sampleCityNames, searchHospitals, searchParamsFor } from './hospitalService.js';
import { sanitizeActions } from './navigationService.js';
import { availableDates, getSchedules, getSlots, opdStatus } from './opdService.js';
import { getSpecialty } from './specialtyService.js';
import { mergeUnderstanding, shouldAskAi, understandWithAi } from './voice/aiUnderstandService.js';
import { understand } from './voice/intentService.js';
import { chooseReplyLanguage, getLanguage, localizeParts } from './voice/languageService.js';
import { renderParts } from './voice/messages.js';
import { translateText } from './voice/translationService.js';

// A question we asked ("Which area?") stays open for 10 minutes.
const PENDING_TTL_MS = 10 * 60 * 1000;
// The phone's location, the last search and the open hospital are remembered for 30 minutes.
const MEMORY_TTL_MS = 30 * 60 * 1000;

const FORM_FIELDS = ['specialty', 'date', 'time', 'name', 'age', 'phone'];
const DETAIL_FIELDS = ['name', 'age', 'phone'];
const STEP_FIELD = { department: 'specialty', date: 'date', time: 'time' };
// After these, an earlier question ("Which area?") is no longer open.
const CLEARS_PENDING = new Set(['EMERGENCY', 'GO_HOME', 'GO_BACK', 'SHOW_APPOINTMENTS', 'VISIT_GUIDANCE', 'OPEN_LANGUAGE']);
// "Stop" and "repeat" must not replace the reply that "repeat" will say again.
const KEEPS_LAST_REPLY = new Set(['STOP', 'REPEAT']);
// Why sample hospitals are shown instead of real ones (see searchHospitals' fallbackReason).
const REAL_DATA_NOTES = { loading: 'real_data_loading', unavailable: 'real_data_unavailable', none_found: 'real_data_none' };

const isFresh = (item, ttl, nowMs) => Boolean(item?.at) && nowMs - item.at <= ttl;

// The question we are waiting for an answer to ("confirm", "location", "cancel_choice", ...), if any.
const awaitingOf = (ctx) => ctx.screen.awaiting || ctx.state.pending?.type;

const ordinalIndex = (ordinal, count) => {
  const index = ordinal === 'last' ? count : ordinal;
  return Number.isInteger(index) && index >= 1 && index <= count ? index : null;
};

// Only what the reply needs, so the saved chat stays small.
const hospitalRef = (hospital) => ({ name: hospital.name, names: { hi: hospital.names?.hi ?? null } });
const placeRef = (place) => ({ name: place.name ?? null, names: { hi: place.names?.hi ?? null } });
const cityList = () => ({ en: sampleCityNames('en').join(', '), hi: sampleCityNames('hi').join(', ') });
const hasLocationWords = (entities) =>
  Boolean(entities.place || entities.placeQuery || entities.pincode || entities.nearMe);
const withoutEmpty = (object) => Object.fromEntries(Object.entries(object).filter(([, value]) => value != null));

// Phone numbers are not kept in the chat history.
const maskNumbers = (text) =>
  String(text ?? '').replace(/\d(?:[\s-]?\d){6,}/g, (match) => {
    const digits = match.replace(/\D/g, '');
    return `${'*'.repeat(digits.length - 4)}${digits.slice(-4)}`;
  });

function slimEntities(entities) {
  const { place, ...rest } = entities;
  if (!place) return rest;
  return {
    ...rest,
    place: { type: place.type, key: place.key ?? null, name: place.name, cityName: place.cityName ?? null, pincode: place.pincode ?? null },
  };
}

async function loadHospital(id) {
  if (!id) return null;
  try {
    return await findHospitalDoc(id);
  } catch (err) {
    if (err instanceof HttpError && err.status === 404) return null;
    throw err;
  }
}

function createContext({ state, screen, userId, uiLanguage, now, nowMs }) {
  const ctx = {
    state,
    screen,
    userId,
    uiLanguage,
    now,
    nowMs,
    parts: [],
    actions: [],
    data: {},
    newLanguage: null,
    say: (key, params) => {
      ctx.parts.push(params ? { key, params } : { key });
    },
    act: (type, fields = {}) => {
      ctx.actions.push({ type, ...fields });
    },
    // Remember that we asked a question, so a short answer ("Jayanagar", "yes") makes sense.
    wait: (type, extra = {}) => {
      ctx.state.pending = { type, ...withoutEmpty(extra), at: nowMs };
    },
    done: () => {
      delete ctx.state.pending;
    },
  };
  return ctx;
}

// ---------- OPD ----------
function pickSpecialty(hospital, wanted) {
  if (wanted && hospital.specialties.includes(wanted)) return wanted;
  if (hospital.specialties.includes('general_medicine')) return 'general_medicine';
  return hospital.specialties[0] ?? null;
}

async function opdParts(hospital, specialty, now) {
  const schedules = specialty ? await getSchedules(hospital._id, specialty) : [];
  const status = opdStatus(schedules, now);
  const { today, next } = status;
  const parts = [];
  if (status.status === 'open') {
    parts.push({ key: 'opd_open', params: { specialty, to: today.closesAt, regTime: today.registrationUntil } });
  } else if (status.status === 'opens_later') {
    parts.push({ key: 'opd_opens_later', params: { specialty, from: today.opensAt } });
  } else if (status.status === 'closed_today' || status.status === 'not_today') {
    parts.push({ key: `opd_${status.status}`, params: { specialty, date: next.date, from: next.opensAt } });
  } else {
    parts.push({ key: 'opd_no_opd', params: { specialty } });
  }
  return { parts, status };
}

// ---------- which hospital is meant? ----------
function resultIds(ctx) {
  const fromScreen = ctx.screen.resultIds;
  return fromScreen?.length ? fromScreen : (ctx.state.lastResults ?? []);
}

// "the second one" -> from the list; otherwise the hospital on screen, or the one opened last.
function contextHospital(ctx, entities) {
  const { screen, state } = ctx;
  const ids = resultIds(ctx);
  if (entities.ordinal !== undefined && ids.length && screen.name !== 'booking') {
    const index = ordinalIndex(entities.ordinal, ids.length);
    return index ? { id: ids[index - 1] } : { badIndex: true, count: ids.length };
  }
  if (screen.hospitalId && ['hospital', 'opd', 'booking'].includes(screen.name)) return { id: screen.hospitalId };
  if (screen.name === 'results') return ids.length === 1 ? { id: ids[0] } : { ambiguous: ids.length > 1 };
  if (isFresh(state.currentHospital, MEMORY_TTL_MS, ctx.nowMs)) return { id: state.currentHospital.id };
  return {};
}

// ---------- search ----------
async function search(ctx, entities, { placeText } = {}) {
  const { state } = ctx;
  const pending = state.pending?.type === 'location' ? state.pending : null;
  const match = entities.specialty ?? null;
  const specialty = match?.id ?? pending?.specialty ?? null;
  const category = entities.category ?? pending?.category ?? null;
  const wanted = { specialty, category };

  if (match?.fromSymptom) ctx.say('specialty_guess', { specialty });
  if (match?.showCaution) ctx.say('caution', { text: getSpecialty(specialty).caution });

  const askAgain = (key, params) => {
    ctx.say(key, params);
    ctx.say('sample_cities', { text: cityList() });
    ctx.wait('location', wanted);
  };

  let location = entities.place ?? null;
  const query = entities.placeQuery ?? placeText;
  if (!location && query) {
    location = await geocode({ query });
    if (!location) return askAgain('place_not_found', { text: query });
  }
  if (!location && entities.pincode) {
    location = await geocode({ pincode: entities.pincode });
    if (!location) return askAgain('place_not_found', { text: entities.pincode });
  }
  if (!location && entities.nearMe) {
    if (!isFresh(state.userLocation, MEMORY_TTL_MS, ctx.nowMs)) {
      ctx.say('getting_location');
      ctx.act('REQUEST_LOCATION', { consented: true });
      ctx.wait('location', { ...wanted, nearMe: true });
      return undefined;
    }
    location = { type: 'coords', lat: state.userLocation.lat, lng: state.userLocation.lng, name: null };
  }
  // "Now show eye hospitals" -> same place as the last search.
  if (!location && (specialty || category) && isFresh(state.lastSearch, MEMORY_TTL_MS, ctx.nowMs)) {
    location = state.lastSearch.location ?? null;
  }
  if (!location) {
    ctx.say(specialty && !match?.fromSymptom ? 'ask_location_specialty' : 'ask_location', { specialty });
    ctx.wait('location', wanted);
    return undefined;
  }
  return runSearch(ctx, location, wanted);
}

async function runSearch(ctx, location, { specialty = null, category = null } = {}) {
  const { state } = ctx;
  const params = searchParamsFor(location, { specialty, category });
  const result = await searchHospitals({ ...params, lang: ctx.uiLanguage });
  ctx.data.search = result;
  if (!result.count) {
    if (result.fallbackReason === 'loading') ctx.say('real_data_still_loading');
    else {
      ctx.say(specialty ? 'no_results_specialty' : 'no_results', { specialty });
      ctx.say('sample_cities', { text: cityList() });
    }
    ctx.wait('location', { specialty, category });
    return;
  }
  ctx.done();
  state.lastResults = result.hospitals.map((hospital) => hospital.id);
  state.lastSearch = { location, specialty, category, at: ctx.nowMs };

  const first = result.hospitals[0];
  const real = result.hospitals.filter(isRealHospital);
  // Sample hospitals shown because the real ones could not be found or loaded: say so.
  if (!real.length && REAL_DATA_NOTES[result.fallbackReason]) ctx.say(REAL_DATA_NOTES[result.fallbackReason]);
  if (result.widened) ctx.say('widened');
  if (location.type === 'coords' && !location.name) ctx.say('found_near_you', { hospitals: result.count });
  else ctx.say('found_near_place', { hospitals: result.count, place: placeRef(location) });
  if (specialty && real.length) {
    // The map lists departments for only some hospitals, so we say how many we are sure about.
    const listed = real.filter((hospital) => hospital.specialtyListed).length;
    if (listed === real.length) ctx.say('real_all_list_specialty', { specialty });
    else if (listed) ctx.say('real_some_list_specialty', { count: listed, specialty });
    else ctx.say('real_specialty_not_listed', { specialty });
  } else if (specialty) ctx.say('with_specialty', { specialty });
  // Real hospitals that list the department come first, so the first one is not always the nearest.
  const isNearest = result.hospitals.every((hospital) => hospital.distanceKm === null || first.distanceKm <= hospital.distanceKm);
  if (first.distanceKm !== null) {
    ctx.say(isNearest ? 'nearest_is' : 'first_is_km', { hospital: hospitalRef(first), km: first.distanceKm });
  } else ctx.say('first_is', { hospital: hospitalRef(first) });
  ctx.say(isRealHospital(first) ? 'real_pick_prompt' : 'pick_prompt');
  ctx.act('SHOW_HOSPITALS', { params, hospitalIds: state.lastResults });
}

// ---------- real hospitals (from the map) ----------
// We do not know their OPD timings and cannot book them, so we give their phone number and the real ways to book.
function rememberHospital(ctx, hospital) {
  const id = String(hospital._id);
  ctx.state.currentHospital = { id, at: ctx.nowMs };
  return id;
}

function sayCallBefore(ctx, hospital) {
  ctx.say('real_opd_unknown');
  const phone = phoneOf(hospital);
  if (phone) ctx.say('call_before', { phone });
  else ctx.say('no_phone_listed');
}

function cannotBook(ctx, hospital) {
  const id = rememberHospital(ctx, hospital);
  delete ctx.state.booking;
  ctx.done();
  ctx.say('booking_not_available', { hospital: hospitalRef(hospital) });
  const phone = phoneOf(hospital);
  if (phone) ctx.say('call_phone', { phone });
  ctx.say('booking_real_ways');
  ctx.act('OPEN_HOSPITAL', { hospitalId: id, specialty: null });
}

// ---------- hospital and OPD ----------
async function openHospital(ctx, hospitalId, wantedSpecialty) {
  const hospital = await loadHospital(hospitalId);
  if (!hospital) return ctx.say('no_list');
  const id = rememberHospital(ctx, hospital);
  const specialty = pickSpecialty(hospital, wantedSpecialty);
  ctx.say('opening_hospital', { hospital: hospitalRef(hospital) });
  if (isRealHospital(hospital)) {
    sayCallBefore(ctx, hospital);
    ctx.say('real_cannot_book');
    ctx.say('booking_real_ways');
  } else {
    const { parts } = await opdParts(hospital, specialty, ctx.now);
    ctx.parts.push(...parts);
    ctx.say('after_open_prompt');
  }
  ctx.act('OPEN_HOSPITAL', { hospitalId: id, specialty });
  return undefined;
}

async function selectResult(ctx, entities) {
  const ids = resultIds(ctx);
  if (!ids.length) return ctx.say('no_list');
  const index = ordinalIndex(entities.ordinal, ids.length);
  if (!index) return ctx.say('no_such_result', { count: ids.length });
  return openHospital(ctx, ids[index - 1], entities.specialty?.id ?? ctx.state.lastSearch?.specialty);
}

async function opdTimings(ctx, entities) {
  if (entities.ordinal === undefined && hasLocationWords(entities)) return search(ctx, entities);
  const target = contextHospital(ctx, entities);
  if (target.badIndex) return ctx.say('no_such_result', { count: target.count });
  if (target.ambiguous) return ctx.say('which_one');
  const hospital = await loadHospital(target.id);
  if (!hospital) {
    if (entities.specialty) return search(ctx, entities);
    return ctx.say('which_hospital_opd');
  }
  const id = rememberHospital(ctx, hospital);
  if (isRealHospital(hospital)) {
    sayCallBefore(ctx, hospital);
    ctx.act('SHOW_OPD', { hospitalId: id, specialty: null });
    return undefined;
  }
  // A department the person named is used as-is, so "no cardiology OPD here" can be said.
  const specialty =
    entities.specialty?.id ?? pickSpecialty(hospital, ctx.screen.specialty ?? ctx.state.lastSearch?.specialty);
  const { parts, status } = await opdParts(hospital, specialty, ctx.now);
  ctx.parts.push(...parts);
  if (status.weekly.length) {
    const { opensAt, closesAt } = status.weekly[0];
    ctx.say('opd_days', { days: status.days, from: opensAt, to: closesAt });
  }
  ctx.act('SHOW_OPD', { hospitalId: id, specialty });
  return undefined;
}

// ---------- booking ----------
const emptyForm = (form = {}) => Object.fromEntries(FORM_FIELDS.map((field) => [field, form?.[field] ?? null]));

function updatesFrom(entities) {
  const updates = {};
  if (entities.specialty) updates.specialty = entities.specialty.id;
  for (const field of ['date', 'time', ...DETAIL_FIELDS]) {
    if (entities[field] !== undefined) updates[field] = entities[field];
  }
  return updates;
}

function nextStep(form) {
  if (!form.specialty) return 'department';
  if (!form.date) return 'date';
  if (!form.time) return 'time';
  if (!form.name || !form.age) return 'details';
  return 'review';
}

// The booking that is open on screen (the screen's form wins over what we remembered).
function activeBooking(ctx) {
  const { screen, state } = ctx;
  if (screen.name !== 'booking' || !screen.hospitalId) return null;
  const saved = state.booking?.hospitalId === screen.hospitalId ? state.booking.form : {};
  return { hospitalId: screen.hospitalId, form: { ...emptyForm(saved), ...withoutEmpty(screen.form ?? {}) } };
}

async function checkDate(hospitalId, specialty, date, now) {
  const day = await getSlots({ hospitalId, specialty, date, now });
  if (!day.reason) return { ok: true, day };
  const parts = [];
  if (day.reason === 'past_date') parts.push({ key: 'past_date' });
  else if (day.reason === 'out_of_window') parts.push({ key: 'out_of_window' });
  else if (day.reason === 'no_opd') parts.push({ key: 'no_opd_on_date', params: { specialty, date } });
  else parts.push({ key: 'no_free_times' });
  const dates = await availableDates({ hospitalId, specialty, now, limit: 3 });
  if (dates.length) parts.push({ key: 'next_dates', params: { dates: dates.map((d) => d.date) } });
  return { ok: false, parts };
}

function checkTime(day, time) {
  const free = day.slots.filter((slot) => slot.available).map((slot) => slot.time);
  if (free.includes(time)) return { ok: true };
  const target = toMinutes(time);
  const nearest = [...free]
    .sort((a, b) => Math.abs(toMinutes(a) - target) - Math.abs(toMinutes(b) - target))
    .slice(0, 4)
    .sort();
  return {
    ok: false,
    parts: [
      { key: 'slot_unavailable', params: { time } },
      nearest.length ? { key: 'free_times', params: { times: nearest } } : { key: 'no_free_times' },
    ],
  };
}

async function stepOptions(hospital, form, step, now, day) {
  if (step === 'department') return [...hospital.specialties];
  if (step === 'date') {
    const dates = await availableDates({ hospitalId: hospital._id, specialty: form.specialty, now, limit: 7 });
    return dates.map((d) => d.date);
  }
  if (step === 'time') {
    const slots =
      day?.date === form.date ? day : await getSlots({ hospitalId: hospital._id, specialty: form.specialty, date: form.date, now });
    return slots.slots.filter((slot) => slot.available).map((slot) => slot.time);
  }
  return [];
}

// Applies what was just said to the booking form, checks it, and asks for the next missing thing.
async function bookingStep(ctx, hospital, baseForm, updates) {
  const hospitalId = hospital._id;
  const form = emptyForm(baseForm);
  const changed = new Set();
  const problems = [];
  const set = (field, value) => {
    if (form[field] !== value) {
      form[field] = value;
      changed.add(field);
    }
  };

  // 1. Department
  if (updates.specialty && updates.specialty !== form.specialty) {
    if (hospital.specialties.includes(updates.specialty)) set('specialty', updates.specialty);
    else problems.push({ key: 'no_department', params: { specialty: updates.specialty } });
  }
  const specialtyChanged = changed.has('specialty');

  // 2. Day: a new day, or the old day again when the department changed.
  let day = null;
  let dateOk = false;
  const date = updates.date ?? (specialtyChanged ? form.date : null);
  if (date && form.specialty) {
    const check = await checkDate(hospitalId, form.specialty, date, ctx.now);
    if (check.ok) {
      day = check.day;
      dateOk = Boolean(updates.date);
      set('date', date);
    } else {
      problems.push(...check.parts);
      set('date', null);
    }
  } else if (date) {
    set('date', date); // checked once the department is known
  }
  const dateChanged = changed.has('date');

  // 3. Time: a new time, or the old time again when the day or department changed.
  let timeOk = false;
  const time = updates.time ?? (dateChanged || specialtyChanged ? form.time : null);
  if (time && form.date && form.specialty) {
    if (day?.date !== form.date) day = await getSlots({ hospitalId, specialty: form.specialty, date: form.date, now: ctx.now });
    const check = checkTime(day, time);
    if (check.ok) {
      timeOk = Boolean(updates.time);
      set('time', time);
    } else {
      problems.push(...check.parts);
      set('time', null);
    }
  } else if (time) {
    set('time', time); // checked once the day is known
  }

  // 4. Patient details
  const detailsGiven = DETAIL_FIELDS.filter((field) => updates[field] != null);
  for (const field of detailsGiven) set(field, updates[field]);

  if (dateOk && timeOk) ctx.say('got_date_time', { date: form.date, time: form.time });
  else if (dateOk) ctx.say('got_date', { date: form.date });
  else if (timeOk) ctx.say('got_time', { time: form.time });
  if (detailsGiven.length) ctx.say('noted');
  ctx.parts.push(...problems);

  const step = nextStep(form);
  const options = await stepOptions(hospital, form, step, ctx.now, day);
  if (step === 'review') {
    ctx.say('review', {
      specialty: form.specialty,
      hospital: hospitalRef(hospital),
      date: form.date,
      time: form.time,
      name: form.name,
      age: form.age,
    });
    ctx.say('confirm_question');
    ctx.wait('confirm');
  } else {
    if (ctx.state.pending?.type === 'confirm') ctx.done();
    if (!problems.length) {
      if (step === 'department') ctx.say('ask_department');
      if (step === 'date') {
        ctx.say('ask_date');
        if (options.length) ctx.say('next_dates', { dates: options.slice(0, 3) });
      }
      if (step === 'time') {
        ctx.say('ask_time');
        if (options.length) ctx.say('free_times', { times: options.slice(0, 4) });
      }
      if (step === 'details') {
        const missing = ['name', 'age'].filter((field) => !form[field]);
        if (missing.length === 2) ctx.say('ask_details');
        else ctx.say('ask_missing', { fields: missing });
      }
    }
  }

  for (const field of changed) ctx.act('FILL_FIELD', { field, value: form[field] });
  ctx.act('GO_TO_STEP', { step });
  const id = String(hospitalId);
  ctx.state.booking = { hospitalId: id, form, at: ctx.nowMs };
  ctx.data.booking = { hospitalId: id, step, form, options };
}

async function continueBooking(ctx, booking, updates) {
  const hospital = await loadHospital(booking.hospitalId);
  if (!hospital) return ctx.say('which_hospital_book');
  if (isRealHospital(hospital)) return cannotBook(ctx, hospital);
  return bookingStep(ctx, hospital, booking.form, updates);
}

async function startBooking(ctx, entities) {
  const booking = activeBooking(ctx);
  if (booking) return continueBooking(ctx, booking, updatesFrom(entities));
  if (entities.ordinal === undefined && hasLocationWords(entities)) return search(ctx, entities);

  const target = contextHospital(ctx, entities);
  if (target.badIndex) return ctx.say('no_such_result', { count: target.count });
  if (target.ambiguous) return ctx.say('which_one');
  const hospital = await loadHospital(target.id);
  if (!hospital) {
    if (entities.specialty) return search(ctx, entities);
    ctx.say('which_hospital_book');
    return ctx.wait('location');
  }
  if (isRealHospital(hospital)) return cannotBook(ctx, hospital);

  const id = rememberHospital(ctx, hospital);
  const wanted = entities.specialty?.id ?? ctx.screen.specialty ?? ctx.state.lastSearch?.specialty ?? null;
  const specialty = wanted && hospital.specialties.includes(wanted) ? wanted : null;
  ctx.say(specialty ? 'start_booking_specialty' : 'start_booking', { hospital: hospitalRef(hospital), specialty });
  ctx.act('START_BOOKING', { hospitalId: id, specialty });
  return bookingStep(ctx, hospital, {}, { ...updatesFrom(entities), ...(wanted ? { specialty: wanted } : {}) });
}

async function selectOption(ctx, entities) {
  const booking = activeBooking(ctx);
  const field = STEP_FIELD[ctx.screen.step];
  const options = ctx.screen.options ?? [];
  if (!booking || !field || !options.length) return ctx.say('fallback');
  const index = ordinalIndex(entities.ordinal, options.length);
  if (!index) return ctx.say('no_such_option', { count: options.length });
  const value = options[index - 1];
  const valid =
    (field === 'specialty' && typeof value === 'string') ||
    (field === 'date' && isValidDateString(value)) ||
    (field === 'time' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value));
  if (!valid) return ctx.say('fallback');
  return continueBooking(ctx, booking, { [field]: value });
}

async function booked(ctx, appointmentId) {
  let appointment = null;
  if (ctx.userId && appointmentId) {
    try {
      appointment = await getAppointment(appointmentId, ctx.userId);
    } catch (err) {
      if (!(err instanceof HttpError)) throw err;
    }
  }
  if (!appointment) return ctx.say('fallback');
  delete ctx.state.booking;
  ctx.done();
  ctx.say('booked', {
    specialty: appointment.specialty,
    hospital: hospitalRef(appointment.hospital ?? { name: '' }),
    date: appointment.date,
    time: appointment.time,
    ref: appointment.referenceNumber,
  });
  if (appointment.isDemo) ctx.say('not_sent_to_hospital');
  ctx.say('before_visit');
  ctx.say('say', { text: SPOKEN_SUMMARY });
  const tip = SPECIALTY_TIPS[appointment.specialty]?.[0];
  if (tip) ctx.say('say', { text: tip });
  return undefined;
}

// ---------- simple intents ----------
function changeLanguage(ctx, language) {
  ctx.newLanguage = language;
  ctx.say('lang_changed', { language });
  ctx.act('CHANGE_LANGUAGE', { language });
}

async function showAppointments(ctx) {
  const count = ctx.userId ? await countUpcoming(ctx.userId, ctx.now) : 0;
  if (count === 0) ctx.say('appointments_none');
  else if (count === 1) ctx.say('appointments_one');
  else ctx.say('appointments_count', { count });
  ctx.act('SHOW_APPOINTMENTS');
}

// ---------- cancelling by voice ----------
// Nothing is cancelled until the person says "yes" to a question that names the exact appointment.
const MAX_READ_OUT = 5;

function askToCancel(ctx, appointment) {
  ctx.wait('cancel_confirm', { appointmentId: appointment.id });
  ctx.say('cancel_check', {
    specialty: appointment.specialty,
    hospital: hospitalRef(appointment.hospital ?? { name: '' }),
    date: appointment.date,
    time: appointment.time,
  });
}

async function cancelByVoice(ctx, entities) {
  const upcoming = await upcomingAppointments(ctx.userId, ctx.now);
  if (ctx.screen.name !== 'appointments') ctx.act('SHOW_APPOINTMENTS');
  if (!upcoming.length) {
    ctx.done();
    return ctx.say('cancel_none');
  }

  // Numbers are the same as on screen: "the second one" is the second card in the list.
  let choices = upcoming;
  if (entities.ordinal !== undefined) {
    const index = ordinalIndex(entities.ordinal, upcoming.length);
    if (index) return askToCancel(ctx, upcoming[index - 1]);
    if (upcoming.length > 1) {
      ctx.wait('cancel_choice');
      return ctx.say('no_such_option', { count: upcoming.length });
    }
  } else if (entities.date) {
    const onThatDay = upcoming.filter((appointment) => appointment.date === entities.date);
    if (onThatDay.length) choices = onThatDay;
    else ctx.say('cancel_none_on_date', { date: entities.date });
  }
  if (choices.length === 1) return askToCancel(ctx, choices[0]);

  ctx.wait('cancel_choice');
  if (choices === upcoming) ctx.say('appointments_count', { count: upcoming.length });
  else ctx.say('cancel_count_on_date', { count: choices.length, date: entities.date });
  for (const appointment of choices.slice(0, MAX_READ_OUT)) {
    ctx.say('cancel_item', {
      n: upcoming.indexOf(appointment) + 1,
      specialty: appointment.specialty,
      hospital: hospitalRef(appointment.hospital ?? { name: '' }),
      date: appointment.date,
      time: appointment.time,
    });
  }
  return ctx.say('cancel_which_prompt');
}

async function confirmCancel(ctx) {
  const appointmentId = ctx.state.pending?.appointmentId;
  ctx.done();
  let cancelled = null;
  if (ctx.userId && appointmentId) {
    try {
      cancelled = await cancelAppointment(appointmentId, ctx.userId);
    } catch (err) {
      if (!(err instanceof HttpError) || err.status >= 500) throw err;
    }
  }
  if (!cancelled) return ctx.say('cancel_failed');
  ctx.say('cancel_done', {
    specialty: cancelled.specialty,
    hospital: hospitalRef(cancelled.hospital ?? { name: '' }),
    date: cancelled.date,
  });
  if (ctx.screen.name !== 'appointments') ctx.act('SHOW_APPOINTMENTS');
  return undefined;
}

function visitGuidance(ctx, entities) {
  const specialty = entities.specialty?.id ?? ctx.screen.specialty ?? null;
  ctx.say('guidance_intro');
  ctx.say('say', { text: SPOKEN_SUMMARY });
  const tip = specialty ? SPECIALTY_TIPS[specialty]?.[0] : null;
  if (tip) ctx.say('say', { text: tip });
  ctx.act('SHOW_GUIDANCE', { specialty });
}

function repeat(ctx) {
  const last = ctx.state.lastReply;
  if (!last?.parts?.length) return ctx.say('nothing_to_repeat');
  ctx.parts.push(...last.parts);
  return ctx.act('REPEAT');
}

async function unknown(ctx, entities, text) {
  if (entities.pincode) return search(ctx, entities);
  // We asked "Which area?" and got a short answer we don't know: try it as a place name.
  const answer = String(text ?? '').trim();
  const words = answer.split(/\s+/u).filter(Boolean);
  if (ctx.state.pending?.type === 'location' && words.length && words.length <= 4 && /^[\p{L}\p{M}\s.'-]+$/u.test(answer)) {
    return search(ctx, entities, { placeText: answer });
  }
  return ctx.say('fallback');
}

async function route(ctx, { intent, entities, reply }, text) {
  if (entities.switchLanguage) changeLanguage(ctx, entities.switchLanguage);
  switch (intent) {
    case 'GENERAL':
      // A short, kind answer written by the AI, already in the person's language (see aiUnderstandService.js).
      return ctx.say('say', { text: reply.text, lang: reply.lang });
    case 'EMERGENCY':
      ctx.say('emergency');
      ctx.act('SHOW_EMERGENCY');
      ctx.data.emergencyNumbers = EMERGENCY_NUMBERS;
      return undefined;
    case 'STOP':
      ctx.act('STOP_SPEAKING');
      return ctx.say('stopped');
    case 'REPEAT':
      return repeat(ctx);
    case 'CONFIRM':
      if (awaitingOf(ctx) === 'cancel_confirm') return confirmCancel(ctx);
      if (awaitingOf(ctx) === 'cancel_choice') return ctx.say('cancel_which_prompt');
      ctx.done();
      ctx.say('booking_now');
      return ctx.act('CONFIRM');
    case 'CANCEL': {
      const keepAppointment = awaitingOf(ctx)?.startsWith('cancel_');
      ctx.done();
      if (keepAppointment) return ctx.say('cancel_kept');
      ctx.say('booking_cancelled');
      return ctx.act('CANCEL');
    }
    case 'CHANGE_LANGUAGE':
      return changeLanguage(ctx, entities.language);
    case 'OPEN_LANGUAGE':
      ctx.say('choose_language');
      return ctx.act('NAVIGATE', { screen: 'language' });
    case 'GO_HOME':
      ctx.say('going_home');
      return ctx.act('NAVIGATE', { screen: 'home' });
    case 'GO_BACK':
      ctx.say('going_back');
      return ctx.act('GO_BACK');
    case 'SHOW_APPOINTMENTS':
      return showAppointments(ctx);
    case 'CANCEL_APPOINTMENT':
      return cancelByVoice(ctx, entities);
    case 'VISIT_GUIDANCE':
      return visitGuidance(ctx, entities);
    case 'HELP':
      return ctx.say('help');
    case 'BOOK_APPOINTMENT':
      return startBooking(ctx, entities);
    case 'OPD_TIMINGS':
      return opdTimings(ctx, entities);
    case 'FILL_FIELD':
    case 'NEXT': {
      const booking = activeBooking(ctx);
      if (!booking) return ctx.say('fallback');
      return continueBooking(ctx, booking, intent === 'NEXT' ? {} : updatesFrom(entities));
    }
    case 'SELECT_OPTION':
      return selectOption(ctx, entities);
    case 'SELECT_RESULT':
      return selectResult(ctx, entities);
    case 'PROVIDE_LOCATION':
    case 'SEARCH_HOSPITAL': {
      // On the booking screen, just saying a department fills in the department.
      const booking = activeBooking(ctx);
      if (booking && entities.specialty && !hasLocationWords(entities)) {
        return continueBooking(ctx, booking, { specialty: entities.specialty.id });
      }
      return search(ctx, entities);
    }
    default:
      return unknown(ctx, entities, text);
  }
}

async function handleEvent(ctx, event) {
  const pending = ctx.state.pending?.type === 'location' ? ctx.state.pending : null;
  if (event.type === 'LOCATION') {
    // Rounded to about 10 metres: enough to find hospitals, without keeping an exact home address.
    const lat = Math.round(event.lat * 1e4) / 1e4;
    const lng = Math.round(event.lng * 1e4) / 1e4;
    ctx.state.userLocation = { lat, lng, at: ctx.nowMs };
    if (pending) return runSearch(ctx, { type: 'coords', lat, lng, name: null }, pending);
    return ctx.say('location_saved');
  }
  if (event.type === 'LOCATION_DENIED') {
    ctx.say('location_denied');
    return ctx.wait('location', { specialty: pending?.specialty, category: pending?.category });
  }
  if (event.type === 'BOOKED') return booked(ctx, event.appointmentId);
  return ctx.say('fallback');
}

// ---------- saving the chat ----------
async function loadConversation(sessionId, userId) {
  const found = sessionId ? await Conversation.findOne({ sessionId }).lean() : null;
  const sameUser = found && (!found.user || !userId || found.user === userId);
  if (sameUser) return { sessionId: found.sessionId, state: found.state ?? {} };
  return { sessionId: randomUUID(), state: {} };
}

// Our word rules go first (fast and free). The AI helps when they can't understand, or for languages they don't know.
async function understandText(text, { screen, state, today, language, spokenLanguage }) {
  const byRules = understand(text, { screen, state, today });
  if (!shouldAskAi(byRules)) return byRules;
  const byAi = await understandWithAi(text, {
    screen,
    state,
    today,
    detectedLanguage: byRules.detectedLanguage,
    replyLanguage: spokenLanguage ?? chooseReplyLanguage(language, byRules.detectedLanguage),
  });
  return mergeUnderstanding(byRules, byAi);
}

// The reply is in the language the person spoke (when the server heard it), even if the screen is in
// another language. Events, such as the location arriving, continue in the language of the last reply.
function pickReplyLanguage({ ctx, state, event, language, spokenLanguage, detectedLanguage }) {
  if (ctx.newLanguage) return ctx.newLanguage;
  if (spokenLanguage) return spokenLanguage;
  if (event && state.talk?.app === language && state.talk.reply) return state.talk.reply;
  return chooseReplyLanguage(language, detectedLanguage);
}

// The reply in the person's language: the app's own English or Hindi text, translated by the AI when needed.
async function writeReply(parts, replyLanguage) {
  if (parts.every((part) => part.params?.lang === replyLanguage)) {
    return { text: renderParts(parts), lang: replyLanguage };
  }
  const reply = localizeParts(parts, replyLanguage);
  if (reply.lang === replyLanguage) return reply;
  const translated = await translateText(renderParts(parts, 'en'), replyLanguage);
  return translated ? { text: translated, lang: replyLanguage } : reply;
}

async function saveConversation(sessionId, { userId, language, state, turns }) {
  const set = { state, language, expiresAt: new Date(Date.now() + CONVERSATION_TTL_MS) };
  if (userId) set.user = userId;
  await Conversation.updateOne(
    { sessionId },
    { $set: set, $push: { turns: { $each: turns, $slice: -MAX_TURNS } } },
    { upsert: true },
  );
}

// A key the voice helper needs is empty: it answers only "API key not set" and does nothing else,
// instead of quietly using the word rules or a Hindi or English reply.
function apiKeyNotSetReply({ sessionId, text }) {
  return {
    sessionId: sessionId ?? null,
    language: 'en',
    detectedLanguage: null,
    text: text ?? null,
    intent: 'API_KEY_NOT_SET',
    confidence: 1,
    understoodBy: null,
    entities: {},
    reply: { text: API_KEY_NOT_SET, language: 'en', bcp47: 'en-IN' },
    actions: [],
    awaiting: null,
    data: {},
    // Only the names of the empty keys, for example ['SARVAM_API_KEY'].
    missingApiKeys: config.missingApiKeys,
  };
}

/**
 * One turn of the voice conversation.
 * Either `text` (what the person said or typed) or `event` (LOCATION, LOCATION_DENIED, BOOKED) is needed.
 * `spokenLanguage` = the language the server heard the person speak, if they spoke.
 */
export async function handleCommand({
  sessionId,
  userId,
  text,
  language = 'en',
  spokenLanguage = null,
  screen = {},
  event,
} = {}) {
  if (config.missingApiKeys.length) return apiKeyNotSetReply({ sessionId, text });

  const nowMs = Date.now();
  const now = nowInIST(new Date(nowMs));
  const conversation = await loadConversation(sessionId, userId);
  const { state } = conversation;

  if (state.pending && !isFresh(state.pending, PENDING_TTL_MS, nowMs)) delete state.pending;
  // "Yes, confirm" only counts while the booking summary is on screen.
  if (state.pending?.type === 'confirm' && screen.name && !(screen.name === 'booking' && screen.step === 'review')) {
    delete state.pending;
  }
  // "Yes, cancel it" only counts while the appointments list is on screen.
  if (state.pending?.type?.startsWith('cancel_') && screen.name && screen.name !== 'appointments') {
    delete state.pending;
  }

  const ctx = createContext({ state, screen, userId, uiLanguage: language, now, nowMs });
  let understood = null;
  if (event) {
    await handleEvent(ctx, event);
  } else {
    understood = await understandText(text, { screen, state, today: now.date, language, spokenLanguage });
    if (CLEARS_PENDING.has(understood.intent)) ctx.done();
    await route(ctx, understood, text);
  }
  if (!ctx.parts.length) ctx.say('fallback');

  const intent = understood?.intent ?? event.type;
  const detectedLanguage = understood?.detectedLanguage ?? null;
  const replyLanguage = pickReplyLanguage({ ctx, state, event, language, spokenLanguage, detectedLanguage });
  const reply = await writeReply(ctx.parts, replyLanguage);
  state.talk = { app: language, reply: replyLanguage };

  if (!KEEPS_LAST_REPLY.has(intent)) state.lastReply = { parts: ctx.parts, at: nowMs };
  const at = new Date(nowMs);
  const turns = [];
  if (text) turns.push({ role: 'user', text: maskNumbers(text).slice(0, 500), intent, at });
  turns.push({ role: 'assistant', text: maskNumbers(reply.text).slice(0, 1000), intent, at });
  await saveConversation(conversation.sessionId, { userId, language: replyLanguage, state, turns });

  return {
    sessionId: conversation.sessionId,
    language: replyLanguage,
    detectedLanguage,
    text: text ?? null,
    intent,
    confidence: understood?.confidence ?? 1,
    // "rules" = the app's own word rules, "ai" = Gemini, null = an event such as LOCATION.
    understoodBy: understood ? (understood.by ?? 'rules') : null,
    entities: understood ? slimEntities(understood.entities) : {},
    reply: {
      text: reply.text,
      language: reply.lang,
      bcp47: getLanguage(reply.lang)?.bcp47 ?? 'en-IN',
    },
    actions: sanitizeActions(ctx.actions),
    awaiting: state.pending?.type ?? null,
    data: ctx.data,
  };
}
