// The only screen actions a voice command may cause. Anything else is dropped.
// This keeps voice control predictable: speech can never run arbitrary code.
import { isValidDateString } from '../utils/time.js';
import { isSpecialtyId } from './specialtyService.js';
import { isSupportedLanguage } from './voice/languageService.js';

export const SCREENS = ['home', 'language', 'results', 'hospital', 'opd', 'booking', 'appointments', 'guidance', 'emergency'];
export const BOOKING_STEPS = ['department', 'date', 'time', 'details', 'review'];
const FIELDS = ['specialty', 'date', 'time', 'name', 'age', 'phone'];
const SEARCH_PARAMS = ['specialty', 'category', 'locality', 'city', 'pincode', 'lat', 'lng', 'placeName', 'q'];

const isHospitalId = (value) => typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);
const isTime = (value) => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const specialtyOrNull = (value) => (isSpecialtyId(value) ? value : null);
const shortText = (value, max = 80) => (typeof value === 'string' ? value.slice(0, max) : null);

function fieldValue(field, value) {
  if (value === null) return { ok: true, value: null };
  switch (field) {
    case 'specialty':
      return { ok: isSpecialtyId(value), value };
    case 'date':
      return { ok: isValidDateString(value), value };
    case 'time':
      return { ok: isTime(value), value };
    case 'age':
      return { ok: Number.isInteger(value) && value >= 1 && value <= 120, value };
    case 'phone':
      return { ok: typeof value === 'string' && /^[6-9]\d{9}$/.test(value), value };
    default:
      return { ok: typeof value === 'string', value: shortText(value) };
  }
}

function searchParams(params = {}) {
  const clean = {};
  for (const key of SEARCH_PARAMS) {
    const value = params[key];
    if (typeof value === 'number' && Number.isFinite(value)) clean[key] = value;
    else if (typeof value === 'string' && value) clean[key] = value.slice(0, 120);
  }
  return clean;
}

const RULES = {
  NAVIGATE: (a) => SCREENS.includes(a.screen) && { screen: a.screen },
  GO_BACK: () => ({}),
  SHOW_HOSPITALS: (a) => ({
    params: searchParams(a.params),
    hospitalIds: (a.hospitalIds ?? []).filter(isHospitalId).slice(0, 50),
  }),
  OPEN_HOSPITAL: (a) => isHospitalId(a.hospitalId) && { hospitalId: a.hospitalId, specialty: specialtyOrNull(a.specialty) },
  SHOW_OPD: (a) => isHospitalId(a.hospitalId) && { hospitalId: a.hospitalId, specialty: specialtyOrNull(a.specialty) },
  START_BOOKING: (a) =>
    isHospitalId(a.hospitalId) && {
      hospitalId: a.hospitalId,
      specialty: specialtyOrNull(a.specialty),
      date: isValidDateString(a.date) ? a.date : null,
      time: isTime(a.time) ? a.time : null,
    },
  SELECT_OPTION: (a) => Number.isInteger(a.index) && a.index >= 1 && { index: a.index, value: shortText(a.value) },
  FILL_FIELD: (a) => {
    if (!FIELDS.includes(a.field)) return false;
    const { ok, value } = fieldValue(a.field, a.value);
    return ok && { field: a.field, value };
  },
  GO_TO_STEP: (a) => BOOKING_STEPS.includes(a.step) && { step: a.step },
  NEXT: () => ({}),
  CONFIRM: () => ({}),
  CANCEL: () => ({}),
  SHOW_APPOINTMENTS: () => ({}),
  SHOW_GUIDANCE: (a) => ({ specialty: specialtyOrNull(a.specialty) }),
  REQUEST_LOCATION: (a) => ({ consented: a.consented === true }),
  SHOW_EMERGENCY: () => ({}),
  REPEAT: () => ({}),
  STOP_SPEAKING: () => ({}),
  CHANGE_LANGUAGE: (a) => isSupportedLanguage(a.language) && { language: a.language },
};

export const ACTION_TYPES = Object.keys(RULES);

export function sanitizeActions(actions = []) {
  const clean = [];
  for (const action of actions) {
    const fields = RULES[action?.type]?.(action);
    if (fields) clean.push({ type: action.type, ...fields });
  }
  return clean;
}
