// Understands what the person said with Gemini, in any of our languages.
// It is used only when our own word rules don't understand a sentence, or when the sentence is in a
// language the rules don't know (for example Tamil or Bengali). The AI only fills in a fixed form: what the
// person wants and the details they gave. Our code checks every value, then the normal app logic does the
// real search or booking, so the AI can never invent a hospital, a doctor or an OPD time.
import { LANGUAGE_CODES, LANGUAGES } from '../../data/languages.js';
import { SPECIALTIES } from '../../data/specialties.js';
import { addDays, isValidDateString, WEEKDAYS, weekdayOf } from '../../utils/time.js';
import { matchPlace } from '../placeService.js';
import { getSpecialty } from '../specialtyService.js';
import { getAi } from './geminiService.js';
import { INTENTS } from './intentService.js';
import { toAsciiDigits, tokenize } from './normalize.js';

const MEANINGS = {
  EMERGENCY:
    'an emergency now: severe chest pain, cannot breathe, fainted or unconscious, stroke signs (face drooping, ' +
    'slurred speech, one side weak), heavy bleeding, a bad fall or accident, poisoning, wanting to end their life, ' +
    'or asking for an ambulance',
  STOP: 'stop talking / be quiet',
  REPEAT: 'say that again',
  CONFIRM: 'yes / go ahead, answering the yes-or-no question the app just asked',
  CANCEL: 'no / cancel, answering the yes-or-no question the app just asked',
  CHANGE_LANGUAGE: 'use another language in the app; put its code in "language"',
  OPEN_LANGUAGE: 'wants to change the language but did not say which one',
  GO_HOME: 'go to the home screen',
  GO_BACK: 'go back to the previous screen',
  SHOW_APPOINTMENTS: 'see the appointments they already booked',
  CANCEL_APPOINTMENT:
    'cancel an appointment they already booked; if they said which one, put its number in ordinal or its day in date',
  VISIT_GUIDANCE: 'what to take or how to get ready for a hospital visit',
  BOOK_APPOINTMENT: 'book an appointment',
  OPD_TIMINGS: 'OPD (outpatient) days or timings of a hospital',
  HELP: 'what the app can do, or how to use it',
  FILL_FIELD: 'on the booking screen: gives a day, a time, the patient name, age or mobile number',
  SELECT_OPTION: 'on the booking screen: picks one of the numbered choices shown',
  NEXT: 'on the booking screen: go to the next step',
  SELECT_RESULT: 'picks a hospital from the numbered list on screen',
  PROVIDE_LOCATION: 'only says where they are (an area, city, PIN code or "near me"), after the app asked',
  SEARCH_HOSPITAL: 'wants a hospital, doctor or department, or describes a health problem',
  GENERAL: 'anything else: a greeting, thanks, small talk, loneliness, or a general health question; fill "reply"',
  UNKNOWN: 'cannot tell what they want (for example noise or half a sentence)',
};
export const AI_INTENTS = [...INTENTS.filter((intent) => intent !== 'UNKNOWN'), 'GENERAL', 'UNKNOWN'];

const CATEGORIES = ['medical_college', 'district', 'chc', 'uphc'];
const BOOKING_FIELDS = ['date', 'time', 'name', 'age', 'phone'];
const YES_NO_QUESTIONS = new Set(['confirm', 'location_consent', 'cancel_confirm', 'cancel_choice']);
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const PINCODE = /^[1-9]\d{5}$/;
const PHONE = /^[6-9]\d{9}$/;

const SCHEMA = {
  type: 'object',
  properties: {
    intent: { type: 'string', enum: AI_INTENTS },
    specialty: { type: 'string', enum: ['', ...SPECIALTIES.map((specialty) => specialty.id)] },
    fromSymptom: { type: 'boolean' },
    category: { type: 'string', enum: ['', ...CATEGORIES] },
    place: { type: 'string' },
    nearMe: { type: 'boolean' },
    pincode: { type: 'string' },
    date: { type: 'string' },
    time: { type: 'string' },
    ordinal: { type: 'integer' },
    name: { type: 'string' },
    age: { type: 'integer' },
    phone: { type: 'string' },
    language: { type: 'string', enum: ['', ...LANGUAGE_CODES] },
    reply: { type: 'string' },
  },
  required: ['intent'],
};

const SYSTEM = [
  'You work inside SwasthyaSaathi, a voice app that helps elderly people in India find government hospitals, check OPD timings and book demo appointments.',
  'You get ONE thing the person said. It may be in any Indian language, in English, or mixed, and may contain speech-to-text mistakes.',
  'Fill in the JSON form about what they want. The app itself does the searching and booking, so never invent hospitals, doctors or timings.',
  '',
  'intent (choose one):',
  ...AI_INTENTS.map((intent) => `- ${intent}: ${MEANINGS[intent] ?? intent.toLowerCase().replaceAll('_', ' ')}`),
  '',
  'Other fields (leave out anything the person did not say):',
  '- specialty: the hospital department that fits. If they describe a health problem instead of naming a department, choose the best department and set fromSymptom to true. For fever, weakness or when unsure, use general_medicine.',
  `  Departments: ${SPECIALTIES.map((specialty) => `${specialty.id} = ${specialty.names.en}`).join('; ')}.`,
  '- category: only if they ask for that kind of hospital: medical_college, district (district hospital), chc (community health centre), uphc (primary or urban health centre).',
  '- place: the area, town or city they named, in English letters with its usual spelling (for example "Madurai", "Jayanagar", "Connaught Place"). Never a hospital name.',
  '- nearMe: true if they want hospitals near where they are now.',
  '- pincode: a 6-digit Indian PIN code they said, as digits.',
  '- date: the day they mean, as YYYY-MM-DD. time: as HH:MM in 24-hour time; hospitals work in the daytime, so "3 o\'clock" means 15:00.',
  '- ordinal: the number of the item they picked from a numbered list on screen (1 = first). Use -1 for "the last one".',
  '- name, age, phone: only patient details they give for a booking. Write the name as they said it. Phone: the 10 digits only.',
  `- language: only with CHANGE_LANGUAGE. Codes: ${LANGUAGES.map((language) => `${language.code} = ${language.name}`).join(', ')}.`,
  '- reply: only for GENERAL. One or two short, warm, simple sentences in the reply language, written in its own script, as if talking kindly to an elderly person.',
  '  Never diagnose and never name medicines: suggest seeing a doctor and offer to find a government hospital. If they sound lonely or low, be kind and mention the free Elder Line 14567. If it could be an emergency, choose EMERGENCY instead.',
].join('\n');

function describeContext({ screen = {}, state = {}, today, replyLanguage }) {
  const lines = [`Today is ${WEEKDAYS.en[weekdayOf(today)]}, ${today}. Tomorrow is ${addDays(today, 1)}.`];
  lines.push(`Screen: ${screen.name ?? 'home'}${screen.step ? `, booking step "${screen.step}"` : ''}.`);
  const awaiting = screen.awaiting ?? state.pending?.type;
  if (awaiting === 'location') lines.push('The app just asked which area, city or PIN code they are in.');
  if (awaiting === 'confirm') lines.push('The app just asked: "Shall I book this appointment? Yes or no?"');
  if (awaiting === 'location_consent') lines.push('The app just asked: "May I use your location? Yes or no?"');
  if (awaiting === 'cancel_confirm') {
    lines.push('The app just asked: "Shall I cancel this appointment? Yes or no?" (CONFIRM = yes, cancel it; CANCEL = no, keep it)');
  }
  if (awaiting === 'cancel_choice') {
    lines.push(
      'The app just read out their upcoming appointments with numbers and asked which one to cancel. ' +
        'If they pick one, use CANCEL_APPOINTMENT with its number in ordinal (or its day in date). CANCEL = cancel none.',
    );
  }
  const results = screen.resultIds?.length || state.lastResults?.length || 0;
  if (results) lines.push(`A numbered list of ${results} hospitals is on screen.`);
  if (screen.options?.length) {
    lines.push(`Numbered choices on screen: ${screen.options.map((option, i) => `${i + 1}) ${option}`).join(', ')}.`);
  }
  const language = LANGUAGES.find((item) => item.code === replyLanguage) ?? LANGUAGES[0];
  lines.push(`Reply language: ${language.name} (${language.code}).`);
  return lines.join('\n');
}

const clean = (value, max = 80) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const digitsOf = (value) => toAsciiDigits(clean(value, 30)).replace(/\D/g, '');

// Turns the AI's form into the same shape our word rules give, keeping only values that pass our checks.
export function toUnderstanding(raw, { screen = {}, state = {}, text = '', detectedLanguage = null, replyLanguage = 'en' } = {}) {
  const value = raw && typeof raw === 'object' ? raw : {};
  let intent = AI_INTENTS.includes(value.intent) ? value.intent : 'UNKNOWN';
  const entities = {};

  const specialty = getSpecialty(clean(value.specialty));
  if (specialty) {
    const fromSymptom = value.fromSymptom === true;
    entities.specialty = { id: specialty.id, fromSymptom, showCaution: fromSymptom && Boolean(specialty.caution) };
  }
  if (CATEGORIES.includes(value.category)) entities.category = value.category;

  const pincode = digitsOf(value.pincode);
  if (PINCODE.test(pincode)) entities.pincode = pincode;
  const placeText = clean(value.place, 60);
  const place = placeText || entities.pincode ? matchPlace(tokenize(placeText), { pincode: entities.pincode }) : null;
  if (place) entities.place = place;
  else if (placeText && !entities.pincode) entities.placeQuery = placeText;
  if (value.nearMe === true && !entities.place && !entities.placeQuery) entities.nearMe = true;

  if (isValidDateString(value.date)) entities.date = value.date;
  if (TIME.test(clean(value.time))) entities.time = clean(value.time);
  if (value.ordinal === -1) entities.ordinal = 'last';
  else if (Number.isInteger(value.ordinal) && value.ordinal >= 1 && value.ordinal <= 50) entities.ordinal = value.ordinal;
  const name = clean(value.name);
  if (name) entities.name = name;
  if (Number.isInteger(value.age) && value.age >= 1 && value.age <= 120) entities.age = value.age;
  const phone = digitsOf(value.phone).replace(/^(?:91|0)(?=[6-9]\d{9}$)/, '');
  if (PHONE.test(phone)) entities.phone = phone;

  // "Yes" and "no" only count while the app is waiting for a yes or no.
  const awaiting = screen.awaiting ?? state.pending?.type;
  if ((intent === 'CONFIRM' || intent === 'CANCEL') && !YES_NO_QUESTIONS.has(awaiting)) intent = 'UNKNOWN';
  if (intent === 'CHANGE_LANGUAGE') {
    if (LANGUAGE_CODES.includes(value.language)) entities.language = value.language;
    else intent = 'OPEN_LANGUAGE';
  }
  if (intent === 'FILL_FIELD') {
    entities.fields = BOOKING_FIELDS.filter((field) => entities[field] !== undefined);
    if (!entities.fields.length && !entities.specialty) intent = 'UNKNOWN';
  }
  if ((intent === 'SELECT_OPTION' || intent === 'SELECT_RESULT') && entities.ordinal === undefined) intent = 'UNKNOWN';
  // While choosing which appointment to cancel, "the second one" picks an appointment, not a hospital.
  if ((intent === 'SELECT_OPTION' || intent === 'SELECT_RESULT') && awaiting === 'cancel_choice') intent = 'CANCEL_APPOINTMENT';
  const replyText = intent === 'GENERAL' ? clean(value.reply, 600) : '';
  if (intent === 'GENERAL' && !replyText) intent = 'UNKNOWN';

  return {
    intent,
    confidence: intent === 'UNKNOWN' ? 0.2 : 0.8,
    entities,
    detectedLanguage,
    normalized: tokenize(text).join(' '),
    by: 'ai',
    ...(replyText ? { reply: { text: replyText, lang: replyLanguage } } : {}),
  };
}

// Our word rules know English, Hindi and Hinglish. Ask the AI when they could not understand, or when the
// sentence is written in another language. An emergency or "stop" found by the rules is never second-guessed.
// A "search" with no department, place or "near me" is often a question that only mentions a hospital
// ("What does the Ayushman card give in a government hospital?"), so the AI decides that one too.
const SEARCH_DETAILS = ['specialty', 'place', 'placeQuery', 'pincode', 'nearMe', 'category'];

export function shouldAskAi(byRules) {
  if (!getAi().enabled) return false;
  if (byRules.intent === 'EMERGENCY' || byRules.intent === 'STOP') return false;
  if (byRules.intent === 'UNKNOWN') return true;
  if (byRules.intent === 'SEARCH_HOSPITAL' && !SEARCH_DETAILS.some((key) => byRules.entities?.[key])) return true;
  return Boolean(byRules.detectedLanguage && byRules.detectedLanguage !== 'hi');
}

// Returns the same shape as intentService.understand(), or null if the AI is off or fails.
export async function understandWithAi(text, { screen = {}, state = {}, today, detectedLanguage = null, replyLanguage = 'en' } = {}) {
  const ai = getAi();
  if (!ai.enabled) return null;
  try {
    const { value } = await ai.generateJson({
      system: SYSTEM,
      prompt: `${describeContext({ screen, state, today, replyLanguage })}\n\nWhat the person said:\n<<<${text}>>>`,
      schema: SCHEMA,
    });
    return toUnderstanding(value, { screen, state, text, detectedLanguage, replyLanguage });
  } catch {
    // Gemini logs its own problems; the rules' answer is used instead.
    return null;
  }
}

// The AI's answer wins, except for digits, which the rules copy exactly from what was said.
export function mergeUnderstanding(byRules, byAi) {
  if (!byAi || (byAi.intent === 'UNKNOWN' && byRules.intent !== 'UNKNOWN')) return byRules;
  const entities = { ...byAi.entities };
  if (byRules.entities.pincode) {
    entities.pincode = byRules.entities.pincode;
    if (byRules.entities.place) {
      entities.place = byRules.entities.place;
      delete entities.placeQuery;
      delete entities.nearMe;
    }
  }
  if (byRules.entities.phone) entities.phone = byRules.entities.phone;
  if (byAi.intent === 'FILL_FIELD') entities.fields = BOOKING_FIELDS.filter((field) => entities[field] !== undefined);
  return { ...byAi, entities, normalized: byRules.normalized };
}
