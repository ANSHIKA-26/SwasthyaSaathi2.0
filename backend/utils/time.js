// All OPD times are Indian Standard Time (UTC+5:30, no daylight saving).
const IST_OFFSET_MS = 330 * 60 * 1000;

export const WEEKDAYS = {
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  hi: ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'],
};

const MONTHS = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  hi: ['जनवरी', 'फरवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'],
};

export function nowInIST(date = new Date()) {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    date: ist.toISOString().slice(0, 10),
    time: ist.toISOString().slice(11, 16),
    weekday: ist.getUTCDay(),
    minutes: ist.getUTCHours() * 60 + ist.getUTCMinutes(),
  };
}

export function isValidDateString(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function addDays(dateString, days) {
  const d = new Date(`${dateString}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const weekdayOf = (dateString) => new Date(`${dateString}T00:00:00Z`).getUTCDay();

export function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export const fromMinutes = (total) =>
  `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;

const hindiTimeOfDay = (h) => {
  if (h >= 4 && h < 12) return 'सुबह';
  if (h >= 12 && h < 16) return 'दोपहर';
  if (h >= 16 && h < 20) return 'शाम';
  return 'रात';
};

// Easy-to-hear time: "9 AM", "9:30 AM" / "सुबह 9 बजे", "सुबह साढ़े 9 बजे".
export function formatTime(hhmm, lang = 'en') {
  const [h, m] = hhmm.split(':').map(Number);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  if (lang === 'hi') {
    const prefix = hindiTimeOfDay(h);
    if (m === 0) return `${prefix} ${h12} बजे`;
    if (m === 30) {
      if (h12 === 1) return `${prefix} डेढ़ बजे`;
      if (h12 === 2) return `${prefix} ढाई बजे`;
      return `${prefix} साढ़े ${h12} बजे`;
    }
    return `${prefix} ${h12} बजकर ${m} मिनट`;
  }
  const suffix = h < 12 ? 'AM' : 'PM';
  return m === 0 ? `${h12} ${suffix}` : `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatDate(dateString, lang = 'en', today = nowInIST().date) {
  const d = new Date(`${dateString}T00:00:00Z`);
  const l = lang === 'hi' ? 'hi' : 'en';
  const base = `${WEEKDAYS[l][d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[l][d.getUTCMonth()]}`;
  if (dateString === today) return l === 'hi' ? `आज, ${base}` : `today, ${base}`;
  if (dateString === addDays(today, 1)) return l === 'hi' ? `कल, ${base}` : `tomorrow, ${base}`;
  return base;
}
