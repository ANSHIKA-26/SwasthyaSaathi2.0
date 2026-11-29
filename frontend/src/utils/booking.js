// The booking form, shared by the booking page and the voice helper. Same step rules as the server.
import { cleanPhone } from './format.js';

export const BOOKING_STEPS = ['department', 'date', 'time', 'details', 'review'];

export const EMPTY_FORM = Object.freeze({ specialty: null, date: null, time: null, name: '', age: '', phone: '' });

const isAge = (value) => /^\d{1,3}$/.test(String(value ?? '').trim()) && Number(value) >= 1 && Number(value) <= 120;

export function nextStep(form) {
  if (!form.specialty) return 'department';
  if (!form.date) return 'date';
  if (!form.time) return 'time';
  if (!form.name?.trim() || !isAge(form.age)) return 'details';
  return 'review';
}

// What the server sends (null for empty, age as a number) -> what the inputs show.
export const fromServerForm = (form = {}) => ({
  specialty: form.specialty ?? null,
  date: form.date ?? null,
  time: form.time ?? null,
  name: form.name ?? '',
  age: form.age == null ? '' : String(form.age),
  phone: form.phone ?? '',
});

// What the inputs show -> what the voice helper sends to the server (half-typed values become null).
export const toServerForm = (form) => ({
  specialty: form.specialty,
  date: form.date,
  time: form.time,
  name: form.name.trim() || null,
  age: isAge(form.age) ? Number(form.age) : null,
  phone: cleanPhone(form.phone),
});

// Changing the department or day clears the choices that depended on it.
export function changeField(form, field, value) {
  const next = { ...form, [field]: value };
  if (field === 'specialty' && value !== form.specialty) Object.assign(next, { date: null, time: null });
  if (field === 'date' && value !== form.date) next.time = null;
  return next;
}

// Problems with the patient details, as translation keys.
export function detailProblems(form) {
  const problems = {};
  if (!form.name.trim()) problems.name = 'booking.nameRequired';
  if (!isAge(form.age)) problems.age = 'booking.ageInvalid';
  if (form.phone.trim() && !cleanPhone(form.phone)) problems.phone = 'booking.phoneInvalid';
  return problems;
}

// Where to send the person back to when the server says no.
export const STEP_FOR_ERROR = {
  NO_DEPARTMENT: 'department',
  PAST_DATE: 'date',
  DATE_OUT_OF_RANGE: 'date',
  NO_OPD_ON_DATE: 'date',
  ALREADY_BOOKED: 'date',
  INVALID_SLOT: 'time',
  SLOT_FULL: 'time',
  VALIDATION_ERROR: 'details',
};
