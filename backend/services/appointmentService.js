// Demo appointments. Nothing is sent to a real hospital; every booking is clearly marked "DEMO".
import { randomInt } from 'node:crypto';
import { Appointment, Department, Hospital, User } from '../models/index.js';
import { badRequest, conflict, HttpError, notFound } from '../utils/errors.js';
import { directionsUrl, maskPhone } from '../utils/text.js';
import { nowInIST, toMinutes } from '../utils/time.js';
import { findHospitalDoc, isObjectId, isRealHospital, ORS_URL } from './hospitalService.js';
import { availableDates, BOOKING_WINDOW_DAYS, getSlots } from './opdService.js';
import { specialtyName } from './specialtyService.js';

// No 0/O or 1/I, so the number is easy to read out loud.
const REFERENCE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newReference = () =>
  `DEMO-${Array.from({ length: 6 }, () => REFERENCE_LETTERS[randomInt(REFERENCE_LETTERS.length)]).join('')}`;

const localName = (doc, lang) => (lang !== 'en' && doc?.names?.[lang]) || doc?.name;

// A demo booking never reaches the hospital. These are the real ways to get an OPD appointment:
// call the hospital, register at its counter, or use ORS if the hospital is listed there.
function realBookingHelp(appointment, hospital) {
  return {
    sentToHospital: appointment.isDemo === false,
    hospitalPhone: hospital?.phone || null,
    orsUrl: ORS_URL,
  };
}

// Demo bookings are only for sample hospitals. A booking for a real hospital would look real but never
// reach it, so the app sends people to the hospital, its phone number or ORS instead.
function checkBookable(hospital) {
  if (isRealHospital(hospital)) {
    throw badRequest(
      'This hospital cannot be booked in this app. Please call the hospital or use ORS (ors.gov.in).',
      'BOOKING_NOT_AVAILABLE',
    );
  }
}

function toView(appointment, hospital, department, lang) {
  const language = lang ?? appointment.language ?? 'en';
  const [lng, lat] = hospital?.location?.coordinates ?? [];
  return {
    id: String(appointment._id),
    referenceNumber: appointment.referenceNumber,
    status: appointment.status,
    isDemo: appointment.isDemo !== false,
    date: appointment.date,
    time: appointment.time,
    specialty: appointment.specialty,
    specialtyName: specialtyName(appointment.specialty, language),
    hospital: hospital
      ? {
          id: String(hospital._id),
          slug: hospital.slug,
          name: hospital.name,
          displayName: localName(hospital, language),
          names: hospital.names ?? {},
          address: hospital.address ?? {},
          lat,
          lng,
          directionsUrl: directionsUrl(lat, lng),
          isSample: Boolean(hospital.isSample),
        }
      : null,
    departmentLocation: department?.location ?? null,
    patient: {
      name: appointment.patient?.name,
      age: appointment.patient?.age,
      phone: maskPhone(appointment.patient?.phone) ?? null,
    },
    language: appointment.language,
    realBooking: realBookingHelp(appointment, hospital),
    createdAt: appointment.createdAt,
    cancelledAt: appointment.cancelledAt ?? null,
  };
}

const hasPassed = (appointment, now) =>
  appointment.date < now.date || (appointment.date === now.date && toMinutes(appointment.time) <= now.minutes);

// Slots for one day, or (with no date) the list of days that can be booked.
export async function getSlotsForHospital({ hospitalId, specialty, date, lang = 'en' }) {
  const hospital = await findHospitalDoc(hospitalId);
  checkBookable(hospital);
  const header = { hospitalId: String(hospital._id), specialty, specialtyName: specialtyName(specialty, lang) };
  if (!hospital.specialties.includes(specialty)) {
    throw badRequest('This hospital does not have that department.', 'NO_DEPARTMENT');
  }
  if (!date) {
    const dates = await availableDates({ hospitalId: hospital._id, specialty });
    return { ...header, windowDays: BOOKING_WINDOW_DAYS, dates };
  }
  return { ...header, ...(await getSlots({ hospitalId: hospital._id, specialty, date })) };
}

export async function createAppointment({ userId, hospitalId, specialty, date, time, patient, language = 'en' }) {
  if (!(await User.exists({ _id: userId }))) {
    throw new HttpError(404, 'We could not find your profile. Please reopen the app.', { code: 'USER_NOT_FOUND' });
  }
  const hospital = await findHospitalDoc(hospitalId);
  checkBookable(hospital);
  const department = await Department.findOne({ hospital: hospital._id, specialty }).lean();
  if (!department) throw badRequest('This hospital does not have that department.', 'NO_DEPARTMENT');

  const day = await getSlots({ hospitalId: hospital._id, specialty, date });
  if (day.reason === 'past_date') throw badRequest('That day has already passed.', 'PAST_DATE');
  if (day.reason === 'out_of_window') {
    throw badRequest(`Please choose a day within the next ${BOOKING_WINDOW_DAYS} days.`, 'DATE_OUT_OF_RANGE');
  }
  if (day.reason === 'no_opd') throw badRequest('There is no OPD for this department on that day.', 'NO_OPD_ON_DATE');
  const slot = day.slots.find((s) => s.time === time);
  if (!slot) throw badRequest('That time cannot be booked. Please choose one of the times shown.', 'INVALID_SLOT');
  if (!slot.available) throw conflict('This time is full. Please choose another time.', 'SLOT_FULL');

  const already = await Appointment.exists({ user: userId, hospital: hospital._id, specialty, date, status: 'confirmed' });
  if (already) throw conflict('You already have a booking in this department on this day.', 'ALREADY_BOOKED');

  let appointment = null;
  for (let attempt = 0; attempt < 5 && !appointment; attempt += 1) {
    try {
      appointment = await Appointment.create({
        referenceNumber: newReference(),
        user: userId,
        hospital: hospital._id,
        specialty,
        date,
        time,
        patient,
        language,
      });
    } catch (err) {
      if (err?.code !== 11000) throw err;
      if (!err.keyPattern?.referenceNumber) {
        throw conflict('You already have a booking in this department on this day.', 'ALREADY_BOOKED');
      }
    }
  }
  if (!appointment) throw new Error('Could not make a reference number.');

  // Two people may book the last place at the same moment: the earlier booking wins.
  const winners = await Appointment.find({ hospital: hospital._id, specialty, date, time, status: 'confirmed' })
    .sort({ _id: 1 })
    .limit(slot.capacity)
    .select('_id')
    .lean();
  if (!winners.some((w) => w._id.equals(appointment._id))) {
    await Appointment.deleteOne({ _id: appointment._id });
    throw conflict('This time just got full. Please choose another time.', 'SLOT_FULL');
  }
  return toView(appointment.toObject(), hospital, department, language);
}

async function findOwned(id, userId) {
  const filter = /^DEMO-[A-Z0-9]{6}$/i.test(id)
    ? { referenceNumber: id.toUpperCase(), user: userId }
    : isObjectId(id)
      ? { _id: id, user: userId }
      : null;
  const appointment = filter ? await Appointment.findOne(filter) : null;
  if (!appointment) throw notFound('We could not find this appointment.');
  return appointment;
}

async function withPlace(appointment, lang) {
  const [hospital, department] = await Promise.all([
    Hospital.findById(appointment.hospital).lean(),
    Department.findOne({ hospital: appointment.hospital, specialty: appointment.specialty }).lean(),
  ]);
  return toView(appointment, hospital, department, lang);
}

export async function getAppointment(id, userId, { lang } = {}) {
  const appointment = await findOwned(id, userId);
  return withPlace(appointment.toObject(), lang);
}

export async function listUserAppointments(userId, { lang } = {}) {
  const appointments = await Appointment.find({ user: userId }).sort({ date: 1, time: 1, _id: 1 }).limit(100).lean();
  const hospitalIds = [...new Set(appointments.map((a) => String(a.hospital)))];
  const [hospitals, departments] = await Promise.all([
    Hospital.find({ _id: { $in: hospitalIds } }).lean(),
    Department.find({ hospital: { $in: hospitalIds } }).lean(),
  ]);
  const hospitalById = new Map(hospitals.map((h) => [String(h._id), h]));
  const departmentByKey = new Map(departments.map((d) => [`${d.hospital}:${d.specialty}`, d]));

  const now = nowInIST();
  const upcoming = [];
  const past = [];
  for (const appointment of appointments) {
    const view = toView(
      appointment,
      hospitalById.get(String(appointment.hospital)),
      departmentByKey.get(`${appointment.hospital}:${appointment.specialty}`),
      lang,
    );
    if (appointment.status === 'confirmed' && appointment.date >= now.date) upcoming.push(view);
    else past.push(view);
  }
  return { upcoming, past: past.reverse() };
}

export const countUpcoming = (userId, now = nowInIST()) =>
  Appointment.countDocuments({ user: userId, status: 'confirmed', date: { $gte: now.date } });

// The "Upcoming" list in the same order as on screen, so "cancel the second one" means the second card.
export async function upcomingAppointments(userId, now = nowInIST()) {
  if (!userId) return [];
  const appointments = await Appointment.find({ user: userId, status: 'confirmed', date: { $gte: now.date } })
    .sort({ date: 1, time: 1, _id: 1 })
    .limit(100)
    .select('hospital specialty date time')
    .lean();
  const hospitalIds = [...new Set(appointments.map((a) => String(a.hospital)))];
  const hospitals = await Hospital.find({ _id: { $in: hospitalIds } }).select('name names').lean();
  const hospitalById = new Map(hospitals.map((h) => [String(h._id), h]));
  return appointments.map((a) => ({
    id: String(a._id),
    specialty: a.specialty,
    date: a.date,
    time: a.time,
    hospital: hospitalById.get(String(a.hospital)) ?? null,
  }));
}

export async function cancelAppointment(id, userId, { lang } = {}) {
  const appointment = await findOwned(id, userId);
  if (appointment.status === 'cancelled') throw conflict('This appointment is already cancelled.', 'ALREADY_CANCELLED');
  if (hasPassed(appointment, nowInIST())) throw conflict('This appointment time has already passed.', 'PAST_APPOINTMENT');
  appointment.status = 'cancelled';
  appointment.cancelledAt = new Date();
  await appointment.save();
  return withPlace(appointment.toObject(), lang);
}
