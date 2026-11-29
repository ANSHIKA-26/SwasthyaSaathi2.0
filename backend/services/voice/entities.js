// Pulls useful details out of one sentence: department, place, date, time, name, age, phone, "the second one" ...
import { addDays, isValidDateString, nowInIST } from '../../utils/time.js';
import { matchPlace } from '../placeService.js';
import { isHealthWord, matchSpecialty } from '../specialtyService.js';
import {
  CARDINAL_WORDS, HINDI_NUMBERS, HOUR_WORDS, LANGUAGE_NAMES, MONTH_WORDS, ORDINAL_WORDS, TARIKH_WORDS, VOCAB, WEEKDAY_WORDS,
  createMatcher,
} from './lexicon.js';
import { normalize, toAsciiDigits, tokenize } from './normalize.js';

// Small words that do not change the meaning ("open THE second ONE PLEASE").
export const FILLER = new Set([
  'the', 'a', 'an', 'one', 'please', 'plz', 'pls', 'open', 'show', 'select', 'choose', 'pick', 'see', 'view', 'go',
  'to', 'with', 'number', 'no', 'option', 'hospital', 'it', 'that', 'this', 'me', 'wala', 'wali', 'wale', 'vala',
  'vali', 'waala', 'waali', 'ko', 'kholo', 'khol', 'kholiye', 'dikhao', 'dikhaiye', 'chuno', 'batao', 'ji', 'kripya',
  'वाला', 'वाली', 'वाले', 'को', 'खोलो', 'खोलिए', 'दिखाओ', 'दिखाइए', 'चुनो', 'नंबर', 'जी', 'कृपया',
]);

const isDigits = (token) => /^\d+$/.test(token ?? '');
const near = (list, tokens, index, radius) => {
  for (let j = Math.max(0, index - radius); j <= Math.min(tokens.length - 1, index + radius); j += 1) {
    if (j !== index && list.at(tokens, j) > 0) return true;
  }
  return false;
};

// ---------- phone and PIN code ----------
const PHONE = /^(?:91|0)?([6-9]\d{9})$/;
const PINCODE = /^[1-9]\d{5}$/;

function extractPhoneAndPincode(tokens, used) {
  const found = {};
  for (let i = 0; i < tokens.length; ) {
    if (!isDigits(tokens[i])) {
      i += 1;
      continue;
    }
    const start = i;
    while (isDigits(tokens[i])) i += 1;
    const run = tokens.slice(start, i);
    const joined = run.join('');
    // "January 15 2027" is a date, not PIN code 152027.
    const isMonthDayYear =
      run.length === 2 && run[0].length <= 2 && /^(19|20)\d{2}$/.test(run[1]) && start > 0 && MONTH_WORDS.at(tokens, start - 1);
    const take = (field, value, from, to) => {
      found[field] = value;
      for (let k = from; k < to; k += 1) used.add(k);
    };
    if (!isMonthDayYear && !found.phone && PHONE.test(joined)) take('phone', PHONE.exec(joined)[1], start, i);
    else if (!isMonthDayYear && !found.pincode && PINCODE.test(joined)) take('pincode', joined, start, i);
    else {
      for (let k = start; k < i; k += 1) {
        if (!found.phone && PHONE.test(tokens[k])) take('phone', PHONE.exec(tokens[k])[1], k, k + 1);
        else if (!found.pincode && PINCODE.test(tokens[k])) take('pincode', tokens[k], k, k + 1);
      }
    }
  }
  return found;
}

// ---------- time ----------
const DEDH = new Set(['dedh', 'derh', 'डेढ']);
const DHAI = new Set(['dhai', 'dhaai', 'ढाई']);

function toClock(hour, minute, tokens, index) {
  if (hour > 23 || minute > 59) return undefined;
  let h = hour;
  const morning = near(VOCAB.morning, tokens, index, 3);
  const afternoon = near(VOCAB.afternoon, tokens, index, 3);
  const night = near(VOCAB.night, tokens, index, 3);
  if (night && h === 12) h = 0;
  else if (night && h < 12) h = h >= 5 ? h + 12 : h;
  else if (h < 12 && afternoon) h += 12;
  else if (!morning && !afternoon && h >= 1 && h <= 7) h += 12; // OPDs run in the day: "3 baje" = 3 PM
  return `${String(h).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function hourAt(tokens, i) {
  if (isDigits(tokens[i])) {
    const n = Number(tokens[i]);
    return n >= 0 && n <= 23 ? { hour: n, size: 1 } : null;
  }
  const word = HOUR_WORDS.at(tokens, i);
  return word ? { hour: Number(word.key), size: word.size } : null;
}

function extractTime(raw, tokens, used, { timeStep }) {
  // "10:30", "9.15"
  const clock = /(?<!\d)([01]?\d|2[0-3])\s*[:.]\s*([0-5]\d)(?!\d)/.exec(raw);
  if (clock) {
    const index = tokens.findIndex((t, k) => t === clock[1] && tokens[k + 1] === clock[2]);
    if (index >= 0) {
      used.add(index).add(index + 1);
      return toClock(Number(clock[1]), Number(clock[2]), tokens, index);
    }
  }
  for (let i = 0; i < tokens.length; i += 1) {
    if (used.has(i)) continue;
    const cueAfter = (k) => VOCAB.timeCue.at(tokens, k) > 0;
    // "saade 10 baje" / "half past 10"
    const half = VOCAB.halfPast.at(tokens, i);
    if (half) {
      const h = hourAt(tokens, i + half);
      if (h && h.hour >= 1 && h.hour <= 12) {
        used.add(i + half);
        return toClock(h.hour, 30, tokens, i + half);
      }
    }
    if ((DEDH.has(tokens[i]) || DHAI.has(tokens[i])) && (cueAfter(i + 1) || timeStep)) {
      return toClock(DEDH.has(tokens[i]) ? 1 : 2, 30, tokens, i);
    }
    const h = hourAt(tokens, i);
    if (!h) continue;
    const next = i + h.size;
    // "10 30 am", "10 बजकर 30 मिनट"
    if (isDigits(tokens[next]) && tokens[next].length === 2 && Number(tokens[next]) < 60 && (cueAfter(next + 1) || timeStep)) {
      used.add(i).add(next);
      return toClock(h.hour, Number(tokens[next]), tokens, i);
    }
    if (cueAfter(next)) {
      const cueSize = VOCAB.timeCue.at(tokens, next);
      const minutes = tokens[next + cueSize];
      used.add(i);
      if (isDigits(minutes) && minutes.length === 2 && Number(minutes) < 60) {
        used.add(next + cueSize);
        return toClock(h.hour, Number(minutes), tokens, i);
      }
      return toClock(h.hour, 0, tokens, i);
    }
    // "subah 10", "shaam 5"
    const markerBefore =
      i > 0 && (VOCAB.morning.at(tokens, i - 1) || VOCAB.afternoon.at(tokens, i - 1) || VOCAB.night.at(tokens, i - 1));
    if ((markerBefore || timeStep) && isDigits(tokens[i]) && h.hour >= 1 && h.hour <= 12) {
      used.add(i);
      return toClock(h.hour, 0, tokens, i);
    }
  }
  return undefined;
}

// ---------- date ----------
function extractDate(raw, tokens, used, today) {
  const iso = /(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (iso && isValidDateString(iso[0])) return iso[0];

  const numeric = /(?<!\d)(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?(?!\d)/.exec(raw);
  if (numeric) {
    const fromParts = buildDate(Number(numeric[1]), Number(numeric[2]), numeric[3], today);
    if (fromParts) return fromParts;
  }
  if (VOCAB.dayAfterTomorrow.test(tokens)) return addDays(today, 2);
  if (VOCAB.today.test(tokens)) return today;
  if (VOCAB.tomorrow.test(tokens)) return addDays(today, 1);

  const weekday = WEEKDAY_WORDS.best(tokens);
  if (weekday) {
    const todayWeekday = new Date(`${today}T00:00:00Z`).getUTCDay();
    let diff = (Number(weekday.key) - todayWeekday + 7) % 7;
    if (diff === 0 && tokens.some((t) => ['next', 'agle', 'agla', 'अगले', 'अगला'].includes(t))) diff = 7;
    return addDays(today, diff);
  }

  for (let i = 0; i < tokens.length; i += 1) {
    if (used.has(i) || !isDigits(tokens[i])) continue;
    const day = Number(tokens[i]);
    if (day < 1 || day > 31) continue;
    const monthAfter = MONTH_WORDS.at(tokens, i + 1);
    const month = monthAfter ?? (i > 0 ? MONTH_WORDS.at(tokens, i - 1) : null);
    if (month) {
      used.add(i);
      // "15 January 2027" / "January 15 2027"
      const yearIndex = monthAfter ? i + 1 + monthAfter.size : i + 1;
      const yearText = /^(19|20)\d{2}$/.test(tokens[yearIndex] ?? '') ? tokens[yearIndex] : undefined;
      if (yearText) used.add(yearIndex);
      const date = buildDate(day, Number(month.key), yearText, today);
      if (date) return date;
    }
    if (TARIKH_WORDS.at(tokens, i + 1) || (i > 0 && TARIKH_WORDS.at(tokens, i - 1))) {
      used.add(i);
      const [y, m] = today.split('-').map(Number);
      let date = buildDate(day, m, String(y), today);
      if (!date || date < today) date = m === 12 ? buildDate(day, 1, String(y + 1), today) : buildDate(day, m + 1, String(y), today);
      if (date) return date;
    }
  }
  return undefined;
}

function buildDate(day, month, yearText, today) {
  const thisYear = Number(today.slice(0, 4));
  let year = yearText ? Number(yearText.length === 2 ? `20${yearText}` : yearText) : thisYear;
  const make = (y) => `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  let date = make(year);
  if (!isValidDateString(date)) return undefined;
  if (!yearText && date < today) {
    year += 1;
    date = make(year);
  }
  return isValidDateString(date) ? date : undefined;
}

// ---------- age ----------
// "उम्र 68" or "अड़सठ साल": a number next to an age word. A Hindi number word only counts next to an age
// word, because "do" (two) also means "give".
function extractAge(tokens, used, { detailsStep }) {
  const candidates = [];
  for (let i = 0; i < tokens.length; i += 1) {
    if (used.has(i)) continue;
    const inWords = HINDI_NUMBERS.get(tokens[i]);
    if (!inWords && !isDigits(tokens[i])) continue;
    const n = inWords ?? Number(tokens[i]);
    if (n < 1 || n > 120) continue;
    if (near(VOCAB.ageWord, tokens, i, 2)) {
      used.add(i);
      return n;
    }
    if (!inWords) candidates.push(i);
  }
  if (detailsStep && candidates.length === 1) {
    used.add(candidates[0]);
    return Number(tokens[candidates[0]]);
  }
  return undefined;
}

// ---------- "the second one" ----------
const AMBIGUOUS_CARDINALS = new Set(['do', 'ek']); // also mean "give" and "a" in Hindi

function extractOrdinal(tokens, used) {
  const ordinal = ORDINAL_WORDS.best(tokens);
  if (ordinal) return ordinal.key === 'last' ? 'last' : Number(ordinal.key);
  const meaningful = tokens.filter((t) => !FILLER.has(t)).length;
  const nextTo = (i) =>
    (i > 0 && VOCAB.numberWord.at(tokens, i - 1) > 0) || VOCAB.wala.at(tokens, i + 1) > 0;
  for (let i = 0; i < tokens.length; i += 1) {
    const cardinal = CARDINAL_WORDS.at(tokens, i);
    if (!cardinal) continue;
    const ambiguous = AMBIGUOUS_CARDINALS.has(tokens[i]);
    if (nextTo(i) || (!ambiguous && meaningful <= 2) || (ambiguous && meaningful === 1)) return Number(cardinal.key);
  }
  for (let i = 0; i < tokens.length; i += 1) {
    if (used.has(i) || !isDigits(tokens[i])) continue;
    const n = Number(tokens[i]);
    if (n >= 1 && n <= 50 && (nextTo(i) || meaningful <= 2)) return n;
  }
  return undefined;
}

// ---------- name ----------
const NAME_CUES = [
  /(?:^|[\s,.])(?:my|patient'?s?|the patient'?s?)\s+name\s+is\s+(.+)/iu,
  /(?:^|[\s,.])name\s*(?:is|:)?\s+(.+)/iu,
  /(?:^|[\s,.])(?:mera|meraa|mere|patient\s+ka|mareez\s+ka|marij\s+ka)\s+naam\s+(?:hai\s+)?(.+)/iu,
  /(?:^|[\s,.])naam\s+(?:hai\s+)?(.+)/iu,
  /(?:मेरा|मेरे|मरीज़?\s+का)\s+नाम\s+(?:है\s+)?(.+)/u,
  /नाम\s+(?:है\s+)?(.+)/u,
  /(?:என்|என்னுடைய|எனது)\s+பெயர்\s+(.+)/u,
  /আমার\s+নাম\s+(.+)/u,
  /నా\s+పేరు\s+(.+)/u,
  /ನನ್ನ\s+ಹೆಸರು\s+(.+)/u,
  /എന്റെ\s+പേര്\s+(.+)/u,
  /(?:माझे|माझं)\s+नाव\s+(.+)/u,
  /મારું\s+નામ\s+(.+)/u,
  /ਮੇਰਾ\s+(?:ਨਾਮ|ਨਾਂ)\s+(.+)/u,
  /میرا\s+نام\s+(.+)/u,
];
const NAME_STOP = new Set([
  'and', 'aur', 'or', 'my', 'age', 'aged', 'i', 'am', 'is', 'hai', 'h', 'he', 'hain', 'years', 'year', 'old',
  'phone', 'mobile', 'number', 'no', 'umar', 'umr', 'umra', 'saal', 'sal', 'ka', 'ki', 'ke', 'se', 'hoon', 'hun',
  'hu', 'mera', 'meri', 'mere', 'please', 'उम्र', 'साल', 'वर्ष', 'और', 'है', 'हैं', 'हूं', 'मेरा', 'मेरी', 'मेरे',
  'का', 'की', 'के', 'फोन', 'मोबाइल', 'नंबर', 'आयु', 'ஆகும்', 'বয়স', 'ফোন',
]);
const COMMAND_LISTS = ['yes', 'no', 'next', 'back', 'home', 'repeat', 'stop', 'help', 'emergency', 'search', 'appointment', 'book', 'opd', 'guidance', 'today', 'tomorrow'];

const titleCase = (word) => (/^[a-z]/i.test(word) ? word[0].toUpperCase() + word.slice(1).toLowerCase() : word);

function takeNameWords(text) {
  const words = [];
  for (const rawWord of text.split(/[,.;!?।|]/u)[0].trim().split(/\s+/u)) {
    const word = rawWord.replace(/[^\p{L}\p{M}'-]/gu, '');
    if (!word || /\d/.test(rawWord) || NAME_STOP.has(normalize(word)) || HINDI_NUMBERS.has(normalize(word))) break;
    words.push(titleCase(word));
    if (words.length === 4) break;
  }
  return words.join(' ') || undefined;
}

function extractName(raw, { detailsStep }) {
  for (const cue of NAME_CUES) {
    const match = cue.exec(raw);
    if (match) {
      const name = takeNameWords(match[1]);
      if (name) return name;
    }
  }
  if (!detailsStep) return undefined;
  // On the "patient details" step, plain words at the start are the name: "Ram Kumar, 72, 98765 43210".
  const lead = raw.split(/\d/)[0];
  const leadTokens = tokenize(lead);
  if (!leadTokens.length || leadTokens.length > 4) return undefined;
  if (COMMAND_LISTS.some((list) => VOCAB[list].test(leadTokens)) || matchSpecialty(leadTokens)) return undefined;
  return takeNameWords(lead);
}

// ---------- place said in words we don't know ("hospital in Mysuru") ----------
const PLACE_AFTER = new Set(['in', 'near', 'at', 'around', 'from']);
// "Delhi mein" (in Delhi), and "Karol Bagh ke paas" (near Karol Bagh). Without "ke", "paas ka hospital"
// just means "a nearby hospital", so the words before it are not a place.
const PLACE_IN = new Set(['mein', 'me', 'mai', 'main', 'में']);
const PLACE_NEAR = new Set([
  'paas', 'pass', 'पास', 'nazdeek', 'najdeek', 'नजदीक', 'नज़दीक', 'kareeb', 'karib', 'करीब', 'क़रीब',
]);
const KE = new Set(['ke', 'के']);
// "pairon mein dard" (pain in the feet) is a problem, not a place.
const PAIN_WORDS = new Set([
  'dard', 'dardh', 'takleef', 'taklif', 'jalan', 'sujan', 'soojan', 'khujli', 'dukh', 'pain', 'problem',
  'दर्द', 'तकलीफ', 'तकलीफ़', 'जलन', 'सूजन', 'खुजली', 'दुख', 'परेशानी',
]);
const PLACE_STOP = new Set([
  ...FILLER, 'my', 'here', 'there', 'home', 'house', 'city', 'area', 'is', 'are', 'any', 'some', 'good', 'best', 'big',
  'small', 'mere', 'mera', 'meri', 'ghar', 'yahan', 'yaha', 'idhar', 'wahan', 'yahi', 'ke', 'ki', 'ka', 'hamare',
  'मेरे', 'मेरा', 'घर', 'यहां', 'इधर', 'वहां', 'कोई', 'अच्छा', 'बड़ा', 'शहर', 'इलाके', 'इलाका', 'के', 'की', 'का',
  'knee', 'knees', 'back', 'chest', 'head', 'stomach', 'leg', 'legs', 'hand', 'hands', 'arm', 'arms', 'foot', 'feet',
  'body', 'pain', 'problem', 'problems', 'issue', 'trouble', 'dard', 'takleef', 'taklif', 'bimari', 'pet', 'sir',
  'ghutne', 'pair', 'haath', 'पेट', 'सिर', 'पैर', 'हाथ', 'दर्द', 'तकलीफ', 'बीमारी', 'बिमारी', 'morning', 'evening', 'afternoon',
  'time', 'minutes', 'hours', 'case', 'need', 'want', 'chahiye', 'चाहिए',
  // "is", "are", "was": never part of a place name ("dil ki bimari hai, paas ka hospital").
  'hai', 'hain', 'tha', 'thi', 'hun', 'hoon', 'है', 'हैं', 'था', 'थी', 'थे', 'हूं', 'हूँ',
]);
const DOMAIN_LISTS = ['search', 'government', 'nearMe', 'today', 'tomorrow', 'appointment', 'opd', 'morning', 'afternoon', 'night', 'timeCue', 'book', 'yes', 'no', 'help', 'guidance'];

function isPlaceWord(token) {
  if (!/^[\p{L}\p{M}]+$/u.test(token) || PLACE_STOP.has(token) || isHealthWord(token)) return false;
  if (PLACE_AFTER.has(token) || PLACE_IN.has(token) || PLACE_NEAR.has(token)) return false;
  const one = [token];
  if (DOMAIN_LISTS.some((list) => VOCAB[list].test(one))) return false;
  return !(matchSpecialty(one) || WEEKDAY_WORDS.best(one) || LANGUAGE_NAMES.best(one));
}

function extractPlaceQuery(tokens) {
  for (let i = 0; i < tokens.length; i += 1) {
    if (PLACE_AFTER.has(tokens[i])) {
      const words = [];
      for (let j = i + 1; j < tokens.length && words.length < 3 && isPlaceWord(tokens[j]); j += 1) words.push(tokens[j]);
      if (words.join('').length >= 3) return words.join(' ');
    }
    const placeBefore = PLACE_IN.has(tokens[i]) || (PLACE_NEAR.has(tokens[i]) && KE.has(tokens[i - 1]));
    if (placeBefore && !PAIN_WORDS.has(tokens[i + 1])) {
      let j = i - 1;
      if (KE.has(tokens[j])) j -= 1;
      const words = [];
      for (; j >= 0 && words.length < 3 && isPlaceWord(tokens[j]); j -= 1) words.unshift(tokens[j]);
      if (words.join('').length >= 3) return words.join(' ');
    }
  }
  return undefined;
}

const CATEGORY_WORDS = createMatcher({
  medical_college: ['medical college', 'मेडिकल कॉलेज'],
  district: ['district hospital', 'district', 'zila', 'jila', 'जिला', 'ज़िला'],
  chc: ['chc', 'community health*'],
  uphc: ['uphc', 'phc', 'primary health*', 'urban health*'],
});

export function extractEntities(text, { step, today = nowInIST().date } = {}) {
  const raw = toAsciiDigits(String(text ?? '').normalize('NFC'));
  const tokens = tokenize(raw);
  const used = new Set();
  const entities = {};

  Object.assign(entities, extractPhoneAndPincode(tokens, used));
  entities.time = extractTime(raw, tokens, used, { timeStep: step === 'time' });
  entities.date = extractDate(raw, tokens, used, today);
  entities.age = extractAge(tokens, used, { detailsStep: step === 'details' });
  entities.name = extractName(raw, { detailsStep: step === 'details' });
  entities.ordinal = extractOrdinal(tokens, used);

  const specialty = matchSpecialty(tokens);
  if (specialty) entities.specialty = specialty;
  const place = matchPlace(tokens, { pincode: entities.pincode });
  if (place) entities.place = place;
  else if (!entities.pincode) entities.placeQuery = extractPlaceQuery(tokens);
  entities.nearMe = VOCAB.nearMe.test(tokens) && !entities.place && !entities.placeQuery;
  if (VOCAB.government.test(tokens)) entities.hospitalType = 'government';
  entities.category = CATEGORY_WORDS.best(tokens)?.key;

  const language = LANGUAGE_NAMES.best(tokens);
  if (language && !(language.key === 'ta' && /tamil\s*nadu/.test(tokens.join(' ')))) entities.language = language.key;

  for (const key of Object.keys(entities)) if (entities[key] === undefined || entities[key] === false) delete entities[key];
  return { entities, tokens };
}
