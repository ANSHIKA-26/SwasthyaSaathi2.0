// OPD = Out-Patient Department: the daily clinic where you see a doctor without staying in hospital.
import { Appointment, OpdSchedule } from '../models/index.js';
import { addDays, fromMinutes, nowInIST, toMinutes, weekdayOf } from '../utils/time.js';

// Demo bookings are open for today + the next 13 days.
export const BOOKING_WINDOW_DAYS = 14;
// A slot that starts in less than 30 minutes can no longer be booked.
const SLOT_BUFFER_MINUTES = 30;

const timesOf = (s) => ({
  opensAt: s.opensAt,
  closesAt: s.closesAt,
  registrationFrom: s.registrationFrom,
  registrationUntil: s.registrationUntil,
});

export const getSchedules = (hospitalId, specialty) =>
  OpdSchedule.find({ hospital: hospitalId, specialty }).sort({ weekday: 1 }).lean();

export const weeklySchedule = (schedules = []) =>
  [...schedules].sort((a, b) => a.weekday - b.weekday).map((s) => ({ weekday: s.weekday, ...timesOf(s) }));

// Is the OPD open right now? If not, when does it open next?
export function opdStatus(schedules, now = nowInIST()) {
  const weekly = weeklySchedule(schedules ?? []);
  const days = weekly.map((s) => s.weekday);
  if (!weekly.length) return { status: 'no_opd', today: null, next: null, days, weekly };

  const byDay = new Map(weekly.map((s) => [s.weekday, s]));
  const today = byDay.get(now.weekday) ?? null;
  let next = null;
  for (let i = 1; i <= 7 && !next; i += 1) {
    const date = addDays(now.date, i);
    const schedule = byDay.get(weekdayOf(date));
    if (schedule) next = { date, ...schedule };
  }

  let status = 'not_today';
  if (today) {
    if (now.minutes < toMinutes(today.opensAt)) status = 'opens_later';
    else if (now.minutes < toMinutes(today.closesAt)) status = 'open';
    else status = 'closed_today';
  }
  return { status, today, next, days, weekly };
}

// Appointment times for one day: every 30 minutes, from opening until registration closes.
export function slotTimes(schedule) {
  const step = schedule.slotMinutes || 30;
  const last = toMinutes(schedule.registrationUntil ?? fromMinutes(toMinutes(schedule.closesAt) - 60));
  const times = [];
  for (let m = toMinutes(schedule.opensAt); m <= last; m += step) times.push(fromMinutes(m));
  return times;
}

export const isPastSlot = (date, time, now = nowInIST()) =>
  date < now.date || (date === now.date && toMinutes(time) < now.minutes + SLOT_BUFFER_MINUTES);

export const lastBookableDate = (now = nowInIST()) => addDays(now.date, BOOKING_WINDOW_DAYS - 1);

// All slots for one day, with how many places are left in each.
// reason: null (fine) | past_date | out_of_window | no_opd | full
export async function getSlots({ hospitalId, specialty, date, now = nowInIST() }) {
  const base = { date, weekday: weekdayOf(date), slots: [] };
  if (date < now.date) return { ...base, reason: 'past_date' };
  if (date > lastBookableDate(now)) return { ...base, reason: 'out_of_window' };

  const schedule = await OpdSchedule.findOne({ hospital: hospitalId, specialty, weekday: base.weekday }).lean();
  if (!schedule) return { ...base, reason: 'no_opd' };

  const counts = await Appointment.aggregate([
    { $match: { hospital: schedule.hospital, specialty, date, status: 'confirmed' } },
    { $group: { _id: '$time', count: { $sum: 1 } } },
  ]);
  const booked = new Map(counts.map((c) => [c._id, c.count]));
  const capacity = schedule.capacityPerSlot || 4;
  const slots = slotTimes(schedule)
    .filter((time) => !isPastSlot(date, time, now))
    .map((time) => {
      const remaining = Math.max(0, capacity - (booked.get(time) ?? 0));
      return { time, capacity, remaining, available: remaining > 0 };
    });
  return { ...base, ...timesOf(schedule), slots, reason: slots.some((s) => s.available) ? null : 'full' };
}

// Days (within the booking window) that still have at least one free slot.
export async function availableDates({ hospitalId, specialty, now = nowInIST(), limit = BOOKING_WINDOW_DAYS }) {
  const schedules = await getSchedules(hospitalId, specialty);
  if (!schedules.length) return [];
  const byDay = new Map(schedules.map((s) => [s.weekday, s]));

  const counts = await Appointment.aggregate([
    {
      $match: {
        hospital: schedules[0].hospital,
        specialty,
        status: 'confirmed',
        date: { $gte: now.date, $lte: lastBookableDate(now) },
      },
    },
    { $group: { _id: { date: '$date', time: '$time' }, count: { $sum: 1 } } },
  ]);
  const booked = new Map(counts.map((c) => [`${c._id.date} ${c._id.time}`, c.count]));

  const dates = [];
  for (let i = 0; i < BOOKING_WINDOW_DAYS && dates.length < limit; i += 1) {
    const date = addDays(now.date, i);
    const schedule = byDay.get(weekdayOf(date));
    if (!schedule) continue;
    const capacity = schedule.capacityPerSlot || 4;
    const free = slotTimes(schedule).some(
      (time) => !isPastSlot(date, time, now) && (booked.get(`${date} ${time}`) ?? 0) < capacity,
    );
    if (free) dates.push({ date, weekday: schedule.weekday, ...timesOf(schedule) });
  }
  return dates;
}
