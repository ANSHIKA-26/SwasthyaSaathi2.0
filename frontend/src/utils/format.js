// Dates and times in the words of the chosen language. Dates are plain "YYYY-MM-DD" days in India.
const locale = (lang) => (lang === 'hi' ? 'hi-IN' : 'en-IN');

export function formatDate(date, lang, { weekday = true, year = false } = {}) {
  if (!date) return '';
  return new Intl.DateTimeFormat(locale(lang), {
    weekday: weekday ? 'long' : undefined,
    day: 'numeric',
    month: 'long',
    year: year ? 'numeric' : undefined,
    timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00Z`));
}

export function formatTime(time, lang) {
  if (!time) return '';
  const [hours, minutes] = time.split(':').map(Number);
  return new Intl.DateTimeFormat(locale(lang), { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'UTC' }).format(
    new Date(Date.UTC(2000, 0, 1, hours, minutes)),
  );
}

// 0 = Sunday, like the server.
export function weekdayName(weekday, lang, style = 'long') {
  return new Intl.DateTimeFormat(locale(lang), { weekday: style, timeZone: 'UTC' }).format(new Date(Date.UTC(2023, 0, 1 + weekday)));
}

export const formatKm = (km) => (km < 10 ? km.toFixed(1) : String(Math.round(km)));

// "+91 11 2336 5525" -> "tel:+911123365525". Map phone numbers often have spaces, which a phone link cannot hold.
export const telHref = (phone) => `tel:${String(phone).replace(/[^\d+]/g, '')}`;

// "+91 98765-43210" -> "9876543210" (same rule as the server). Returns null when it is not a mobile number.
export function cleanPhone(value) {
  const digits = String(value ?? '')
    .replace(/[\s()-]/g, '')
    .replace(/^(?:\+91|91(?=\d{10}$)|0(?=\d{10}$))/, '');
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}
