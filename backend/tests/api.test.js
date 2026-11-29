// The real API with a throwaway in-memory database.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { Conversation } from '../models/index.js';
import { addDays, nowInIST } from '../utils/time.js';
import { startTestServer, voiceClient } from './helpers.js';

let api;
before(async () => {
  api = await startTestServer();
});
after(async () => {
  await api?.stop();
});

const register = async (name = 'Test Person') => {
  const res = await api.post('/api/users/register', { name });
  assert.equal(res.status, 201);
  return res.body.id;
};

// A later bookable day, so no slot passes while the tests run.
async function laterDay(hospitalId, specialty) {
  const { body } = await api.get(`/api/appointments/slots?hospitalId=${hospitalId}&specialty=${specialty}`);
  const { date } = body.dates.at(-1);
  const day = await api.get(`/api/appointments/slots?hospitalId=${hospitalId}&specialty=${specialty}&date=${date}`);
  return { date, slots: day.body.slots };
}

describe('basics', () => {
  it('reports health, and gives tips in the right language', async () => {
    const health = await api.get('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.database, 'connected');

    const hindi = await api.get('/api/guidance?specialty=cardiology&lang=hi');
    assert.equal(hindi.body.language, 'hi');
    assert.ok(hindi.body.specialtyTips.length > 0);
    assert.ok(hindi.body.emergencyNumbers.some((entry) => entry.number === '108'));
    // Tamil text is not written into the app yet, so the tips come in English.
    assert.equal((await api.get('/api/guidance?lang=ta')).body.language, 'en');

    const sources = await api.get('/api/meta/sources');
    assert.ok(sources.body.sources.some((source) => source.key === 'sample'));

    const missing = await api.get('/api/no-such-page');
    assert.equal(missing.status, 404);
    assert.equal(missing.body.code, 'NOT_FOUND');
  });
});

describe('hospitals', () => {
  it('searches by area, PIN code, city, map point and words, nearest first', async () => {
    const byArea = await api.get('/api/hospitals/search?locality=jayanagar&specialty=cardiology');
    assert.equal(byArea.status, 200);
    assert.ok(byArea.body.count > 0);
    assert.ok(byArea.body.hospitals.every((h) => h.specialties.includes('cardiology')));
    const distances = byArea.body.hospitals.map((h) => h.distanceKm);
    assert.deepEqual(distances, [...distances].sort((a, b) => a - b));

    const byPin = await api.get('/api/hospitals/search?pincode=560011');
    assert.equal(byPin.body.location.key, 'jayanagar');
    assert.equal(byPin.body.hospitals[0].slug, 'general-jayanagar');

    const byCity = await api.get('/api/hospitals/search?city=Bengaluru&type=government&specialty=cardiology');
    assert.equal(byCity.body.location.key, 'bengaluru');
    assert.ok(byCity.body.count > 0);

    const byPoint = await api.get('/api/hospitals/search?lat=12.925&lng=77.5938');
    assert.equal(byPoint.body.location.type, 'coords');
    assert.ok(byPoint.body.count > 0);

    const byWords = await api.get(`/api/hospitals/search?q=${encodeURIComponent('eye hospital in delhi')}`);
    assert.equal(byWords.body.location.key, 'delhi');
    assert.equal(byWords.body.query.specialty, 'ophthalmology');
  });

  it('says so when a place is not known, and lists the demo cities', async () => {
    const res = await api.get('/api/hospitals/search?q=Atlantis');
    assert.equal(res.body.placeNotFound, true);
    assert.equal(res.body.count, 0);
    assert.ok(res.body.sampleCities.includes('Bengaluru'));
  });

  it('opens a hospital by id or by name-link, with departments and OPD', async () => {
    const bySlug = await api.get('/api/hospitals/general-jayanagar');
    assert.equal(bySlug.status, 200);
    assert.ok(bySlug.body.departments.length > 0);
    const byId = await api.get(`/api/hospitals/${bySlug.body.id}`);
    assert.equal(byId.body.slug, 'general-jayanagar');

    const opd = await api.get('/api/hospitals/general-jayanagar/opd?specialty=cardiology');
    assert.equal(opd.status, 200);
    assert.equal(opd.body.opd.length, 1);
    assert.ok(opd.body.opd[0].days.length > 0);

    assert.equal((await api.get('/api/hospitals/uphc-koramangala/opd?specialty=cardiology')).status, 404);
    assert.equal((await api.get('/api/hospitals/no-such-hospital')).status, 404);
    assert.equal((await api.get('/api/hospitals/bad$id')).status, 400);
  });
});

describe('users', () => {
  it('registers without a login and saves preferences', async () => {
    const created = await api.post('/api/users/register', { name: 'Kamla', preferredLanguage: 'hi' });
    assert.equal(created.status, 201);
    const { id } = created.body;

    const updated = await api.patch(`/api/users/${id}/preferences`, {
      preferredLanguage: 'ta',
      accessibility: { fontScale: 1.5 },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.preferredLanguage, 'ta');
    assert.equal(updated.body.accessibility.fontScale, 1.5);
    assert.equal(updated.body.accessibility.autoSpeak, true);

    assert.equal((await api.get(`/api/users/${id}`)).body.name, 'Kamla');
    assert.equal((await api.get(`/api/users/${randomUUID()}`)).status, 404);
    assert.equal((await api.patch(`/api/users/${id}/preferences`, {})).status, 400);
  });
});

describe('appointments', () => {
  it('books, refuses a second booking the same day, keeps it private, and cancels', async () => {
    const userId = await register('Sita Devi');
    const { date, slots } = await laterDay('general-jayanagar', 'general_medicine');
    const booking = {
      userId,
      hospitalId: 'general-jayanagar',
      specialty: 'general_medicine',
      date,
      time: slots[0].time,
      patient: { name: 'Sita Devi', age: 72, phone: '+91 98765 43210' },
    };
    const created = await api.post('/api/appointments', booking);
    assert.equal(created.status, 201);
    assert.match(created.body.referenceNumber, /^DEMO-[A-Z0-9]{6}$/);
    assert.equal(created.body.isDemo, true);
    assert.deepEqual(created.body.realBooking, { sentToHospital: false, hospitalPhone: null, orsUrl: 'https://ors.gov.in' });
    assert.doesNotMatch(created.body.patient.phone, /98765/);

    const twice = await api.post('/api/appointments', { ...booking, time: slots[1].time });
    assert.equal(twice.status, 409);
    assert.equal(twice.body.code, 'ALREADY_BOOKED');

    const mine = await api.get(`/api/appointments/user/${userId}`);
    assert.equal(mine.body.upcoming.length, 1);
    const byReference = await api.get(`/api/appointments/${created.body.referenceNumber}?userId=${userId}`);
    assert.equal(byReference.body.id, created.body.id);

    const stranger = await register('Someone Else');
    assert.equal((await api.get(`/api/appointments/${created.body.id}?userId=${stranger}`)).status, 404);
    assert.equal((await api.del(`/api/appointments/${created.body.id}?userId=${stranger}`)).status, 404);

    const cancelled = await api.del(`/api/appointments/${created.body.id}?userId=${userId}`);
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.status, 'cancelled');
    const again = await api.del(`/api/appointments/${created.body.id}?userId=${userId}`);
    assert.equal(again.status, 409);
    assert.equal(again.body.code, 'ALREADY_CANCELLED');
  });

  it('stops booking a time once it is full', async () => {
    const { date, slots } = await laterDay('general-jayanagar', 'cardiology');
    const { time, capacity } = slots.at(-1);
    const book = async () =>
      api.post('/api/appointments', {
        userId: await register(),
        hospitalId: 'general-jayanagar',
        specialty: 'cardiology',
        date,
        time,
        patient: { name: 'Patient', age: 65 },
      });
    for (let i = 0; i < capacity; i += 1) assert.equal((await book()).status, 201);
    const full = await book();
    assert.equal(full.status, 409);
    assert.equal(full.body.code, 'SLOT_FULL');

    const day = await api.get(`/api/appointments/slots?hospitalId=general-jayanagar&specialty=cardiology&date=${date}`);
    assert.equal(day.body.slots.find((slot) => slot.time === time).available, false);
  });

  it('explains what is wrong with a booking request', async () => {
    const bad = await api.post('/api/appointments', {
      userId: 'nope',
      hospitalId: 'general-jayanagar',
      specialty: 'magic',
      date: '2026-13-01',
      time: '25:00',
      patient: {},
    });
    assert.equal(bad.status, 400);
    assert.equal(bad.body.code, 'VALIDATION_ERROR');
    const fields = bad.body.details.map((detail) => detail.field);
    for (const field of ['userId', 'specialty', 'date', 'time', 'patient.name']) assert.ok(fields.includes(field), field);

    const userId = await register();
    const valid = { userId, hospitalId: 'general-jayanagar', specialty: 'general_medicine', time: '09:00', patient: { name: 'A', age: 60 } };
    const yesterday = addDays(nowInIST().date, -1);
    const past = await api.post('/api/appointments', { ...valid, date: yesterday });
    assert.equal(past.body.code, 'PAST_DATE');
    const nobody = await api.post('/api/appointments', { ...valid, userId: randomUUID(), date: yesterday });
    assert.equal(nobody.body.code, 'USER_NOT_FOUND');
  });
});

describe('voice assistant', () => {
  it('runs the demo journey: symptom, area, pick a hospital, book, confirm', async () => {
    const userId = await register('Ramesh');
    const voice = voiceClient(api, { userId });

    let reply = await voice.say('I have a heart problem, find a hospital');
    assert.equal(reply.awaiting, 'location');

    reply = await voice.say('Jayanagar');
    const shown = reply.actions.find((action) => action.type === 'SHOW_HOSPITALS');
    assert.equal(shown.params.specialty, 'cardiology');
    assert.ok(shown.hospitalIds.length >= 2);

    reply = await voice.say('open the second one');
    assert.deepEqual(reply.actions[0], { type: 'OPEN_HOSPITAL', hospitalId: shown.hospitalIds[1], specialty: 'cardiology' });

    reply = await voice.say('OPD timings');
    assert.equal(reply.actions[0].type, 'SHOW_OPD');

    reply = await voice.say('book an appointment');
    assert.equal(reply.data.booking.step, 'date');
    assert.equal(reply.data.booking.form.specialty, 'cardiology');

    reply = await voice.say('the first one');
    assert.equal(reply.data.booking.step, 'time');
    reply = await voice.say('the first one');
    assert.equal(reply.data.booking.step, 'details');

    reply = await voice.say('my name is Ramesh Kumar, age 68');
    assert.equal(reply.data.booking.step, 'review');
    assert.equal(reply.awaiting, 'confirm');

    reply = await voice.say('haan');
    assert.deepEqual(reply.actions, [{ type: 'CONFIRM' }]);

    // The website books it after "yes", then tells the assistant.
    const { form } = voice.screen;
    const booked = await api.post('/api/appointments', {
      userId,
      hospitalId: voice.screen.hospitalId,
      specialty: form.specialty,
      date: form.date,
      time: form.time,
      patient: { name: form.name, age: form.age },
    });
    assert.equal(booked.status, 201);
    reply = await voice.event({ type: 'BOOKED', appointmentId: booked.body.id });
    assert.match(reply.reply.text, new RegExp(booked.body.referenceNumber));
    assert.match(reply.reply.text, /hospital has not received it/);

    reply = await voice.say('my appointments');
    assert.match(reply.reply.text, /1 upcoming appointment/);
  });

  it('cancels an appointment by voice, only after a clear yes', async () => {
    const userId = await register('Kamala');
    for (const specialty of ['general_medicine', 'cardiology']) {
      const { date, slots } = await laterDay('general-jayanagar', specialty);
      const res = await api.post('/api/appointments', {
        userId,
        hospitalId: 'general-jayanagar',
        specialty,
        date,
        time: slots[0].time,
        patient: { name: 'Kamala', age: 70 },
      });
      assert.equal(res.status, 201);
    }
    const upcoming = async () => (await api.get(`/api/appointments/user/${userId}`)).body.upcoming;
    const [, second] = await upcoming();
    const voice = voiceClient(api, { userId });

    let reply = await voice.say('cancel my appointment');
    assert.equal(reply.awaiting, 'cancel_choice');
    assert.equal(voice.screen.name, 'appointments');
    assert.match(reply.reply.text, /2 upcoming appointments.*1: .*2: .*Which one/);

    reply = await voice.say('the second one');
    assert.equal(reply.awaiting, 'cancel_confirm');
    assert.ok(reply.reply.text.includes(`cancel your demo appointment for ${second.specialtyName} at`), reply.reply.text);

    reply = await voice.say('no');
    assert.equal(reply.awaiting, null);
    assert.match(reply.reply.text, /nothing is cancelled/);
    assert.equal((await upcoming()).length, 2);

    reply = await voice.say('cancel the first one');
    assert.equal(reply.awaiting, 'cancel_confirm');
    reply = await voice.say('yes, cancel it');
    assert.match(reply.reply.text, /is cancelled/);
    assert.deepEqual((await upcoming()).map((appointment) => appointment.id), [second.id]);

    // A "yes" no longer counts once the appointments list is closed.
    reply = await voice.say('cancel my appointment');
    assert.equal(reply.awaiting, 'cancel_confirm');
    voice.screen = { name: 'home' };
    reply = await voice.say('yes');
    assert.notEqual(reply.intent, 'CONFIRM');
    assert.equal((await upcoming()).length, 1);

    voice.screen = { name: 'appointments' };
    reply = await voice.say('मेरी अपॉइंटमेंट रद्द करो');
    assert.equal(reply.language, 'hi');
    assert.equal(reply.awaiting, 'cancel_confirm');
    reply = await voice.say('हां');
    assert.match(reply.reply.text, /रद्द कर दिया गया/);
    assert.equal((await upcoming()).length, 0);
  });

  it('asks before using the location for "near me", then searches there', async () => {
    const voice = voiceClient(api);
    let reply = await voice.say('eye hospital near me');
    assert.equal(reply.awaiting, 'location');
    assert.deepEqual(reply.actions, [{ type: 'REQUEST_LOCATION', consented: true }]);

    reply = await voice.event({ type: 'LOCATION', lat: 28.6519, lng: 77.1909 });
    const shown = reply.actions.find((action) => action.type === 'SHOW_HOSPITALS');
    assert.equal(shown.params.specialty, 'ophthalmology');
    assert.ok(reply.data.search.count > 0);
    assert.match(reply.reply.text, /near you/);
  });

  it('asks again when the place is not known', async () => {
    const voice = voiceClient(api);
    await voice.say('find a hospital');
    const reply = await voice.say('Atlantis');
    assert.equal(reply.awaiting, 'location');
    assert.match(reply.reply.text, /could not find the place "Atlantis"/);
  });

  it('checks the day and time while booking', async () => {
    const voice = voiceClient(api);
    voice.screen = { name: 'hospital', hospitalId: (await api.get('/api/hospitals/general-jayanagar')).body.id };
    let reply = await voice.say('book appointment for heart');
    assert.equal(reply.data.booking.step, 'date');

    reply = await voice.say('15 January 2020');
    assert.equal(reply.data.booking.form.date, null);
    assert.match(reply.reply.text, /already passed/i);

    const date = reply.data.booking.options[0];
    reply = await voice.say(`${date} at 3 AM`);
    assert.equal(reply.data.booking.form.date, date);
    assert.equal(reply.data.booking.form.time, null);
    assert.match(reply.reply.text, /3 AM is not available/);
  });

  it('replies in Hindi when spoken to in Hindi', async () => {
    const voice = voiceClient(api);
    const reply = await voice.say('मुझे आंखों का अस्पताल दिखाओ दिल्ली में');
    assert.equal(reply.language, 'hi');
    assert.equal(reply.reply.bcp47, 'hi-IN');
    assert.match(reply.reply.text, /दिल्ली/);
  });

  it('does not keep phone numbers in the saved chat', async () => {
    const voice = voiceClient(api);
    voice.screen = {
      name: 'booking',
      step: 'details',
      hospitalId: (await api.get('/api/hospitals/general-jayanagar')).body.id,
      form: { specialty: 'general_medicine' },
    };
    await voice.say('my number is 9876543210');
    const saved = await Conversation.findOne({ sessionId: voice.sessionId }).lean();
    assert.ok(saved.turns.length > 0);
    for (const turn of saved.turns) assert.doesNotMatch(turn.text, /9876543210/);
  });

  it("does not continue someone else's chat", async () => {
    const first = voiceClient(api, { userId: await register() });
    await first.say('help');
    const other = await api.post('/api/voice/command', {
      sessionId: first.sessionId,
      userId: await register(),
      text: 'repeat',
    });
    assert.notEqual(other.body.sessionId, first.sessionId);
    assert.match(other.body.reply.text, /nothing to repeat/i);
  });

  it('uses the browser voice, and explains when voice to text is not ready', async () => {
    // Tests never start the voice model, so it is "off" here.
    const status = await api.get('/api/voice/status');
    assert.equal(status.body.speechToText, 'browser');
    assert.equal(status.body.speech.state, 'off');
    assert.ok(status.body.speech.languages.includes('hi'));
    assert.ok(!status.body.speech.languages.includes('or'));

    const spoken = await api.post('/api/voice/respond', { text: 'नमस्ते', language: 'hi' });
    assert.equal(spoken.body.useBrowserVoice, true);
    assert.equal(spoken.body.bcp47, 'hi-IN');

    const audio = await api.post('/api/voice/transcribe', { audio: 'A'.repeat(200), language: 'hi' });
    assert.equal(audio.status, 503);
    assert.equal(audio.body.code, 'SPEECH_NOT_AVAILABLE');

    // Whisper does not know Odia, so the website must use the browser listener or typing.
    const odia = await api.post('/api/voice/transcribe', { audio: 'A'.repeat(200), language: 'or' });
    assert.equal(odia.status, 400);
    assert.equal(odia.body.code, 'LANGUAGE_NOT_SUPPORTED');
  });

  it('rejects voice requests that are empty or mixed up', async () => {
    assert.equal((await api.post('/api/voice/command', {})).status, 400);
    const both = await api.post('/api/voice/command', { text: 'hi', event: { type: 'LOCATION_DENIED' } });
    assert.equal(both.status, 400);
    const badScreen = await api.post('/api/voice/command', { text: 'hi', screen: { name: 'admin' } });
    assert.equal(badScreen.status, 400);
  });
});
