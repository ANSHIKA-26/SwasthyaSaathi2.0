// Real government hospitals from OpenStreetMap, downloaded with the free Overpass service (no key needed).
//
// The map is cut into squares of 0.1 degree (about 11 km). The first search in a square downloads the
// hospitals in it and in the squares around it, and saves them in our database, so later searches are
// instant. Saved hospitals older than 7 days are still used, and quietly downloaded again in the background.
// Only places whose map tags or name show that the government runs them are kept.
import { config } from '../config/env.js';
import { KNOWN_GOVERNMENT_HOSPITALS } from '../data/knownGovernmentHospitals.js';
import { LANGUAGES } from '../data/languages.js';
import { CITIES, LOCALITIES } from '../data/places.js';
import { Hospital, HospitalArea } from '../models/index.js';
import { idFor } from './seedService.js';
import { matchSpecialty } from './specialtyService.js';
import { normalize, tokenize } from './voice/normalize.js';

const CELL = 0.1;
const MARGIN = 0.1;
// Every point in a square is at least 0.1 degree from the edge of what was downloaded for it.
// 0.1 degree east-west is about 9 km in the far north of India, so 9 km is always fully covered.
export const REAL_KM = 9;
const REFRESH_MS = 7 * 24 * 60 * 60 * 1000;
const RETRY_MS = 10 * 60 * 1000;

let settings = { ...config.realHospitals, waitMs: 10_000, staggerMs: 4_000, timeoutMs: 70_000 };
const inFlight = new Map();

// Lets the tests switch this on and point it at a pretend map server.
export function configureRealHospitals(overrides = {}) {
  settings = { ...settings, ...overrides };
  inFlight.clear();
}

export const realHospitalsOn = () => Boolean(settings.enabled) && settings.overpassUrls.length > 0;
const round4 = (n) => Math.round(n * 1e4) / 1e4;
const round6 = (n) => Math.round(n * 1e6) / 1e6;

export function areaFor(lat, lng) {
  const row = Math.floor(lat / CELL);
  const col = Math.floor(lng / CELL);
  return {
    key: `${row}:${col}`,
    south: round4(row * CELL - MARGIN),
    west: round4(col * CELL - MARGIN),
    north: round4((row + 1) * CELL + MARGIN),
    east: round4((col + 1) * CELL + MARGIN),
  };
}

// Clinics and health centres are only asked for when the name sounds like a government health centre,
// which keeps the download small. Every place is checked again by toHospitalDoc().
const CENTRE_NAMES = 'health cent|health post|phc|chc|uphc|wellness|arogya|dispensary|mohalla|govt|government';

export const buildQuery = ({ south, west, north, east }) =>
  `[out:json][timeout:60][bbox:${south},${west},${north},${east}];(` +
  'nwr["amenity"="hospital"];nwr["healthcare"="hospital"];' +
  `nwr["amenity"="clinic"]["name"~"${CENTRE_NAMES}",i];nwr["healthcare"="centre"]["name"~"${CENTRE_NAMES}",i];` +
  ');out center tags;';

const hostOf = (url) => {
  try {
    return new URL(url).host;
  } catch {
    return 'map server';
  }
};

async function askOne(url, query, signal) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': settings.userAgent,
      Accept: 'application/json',
    },
    body: new URLSearchParams({ data: query }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(settings.timeoutMs)]),
  });
  if (response.status !== 200) {
    await response.body?.cancel().catch(() => {});
    throw new Error(`HTTP ${response.status}`);
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('the reply was not JSON');
  }
  if (!Array.isArray(data?.elements)) throw new Error('the reply had no places');
  if (/runtime error|timed out|out of memory/i.test(data.remark ?? '')) {
    throw new Error(`the server gave up: ${String(data.remark).slice(0, 120)}`);
  }
  return data;
}

// Asks the first map server. If it has not answered after a few seconds, the next one is asked too,
// and a server that fails is replaced by the next one straight away. The first good answer wins.
function askOverpass(query) {
  const urls = settings.overpassUrls;
  return new Promise((resolve, reject) => {
    const controllers = [];
    const errors = [];
    let next = 0;
    let running = 0;
    let done = false;
    let timer = null;

    const finish = () => {
      done = true;
      clearTimeout(timer);
      for (const controller of controllers) controller.abort();
    };

    const startNext = () => {
      if (done || next >= urls.length) return;
      const url = urls[next];
      next += 1;
      running += 1;
      const controller = new AbortController();
      controllers.push(controller);
      clearTimeout(timer);
      if (next < urls.length) {
        timer = setTimeout(startNext, settings.staggerMs);
        timer.unref?.();
      }
      askOne(url, query, controller.signal).then(
        (data) => {
          if (done) return;
          finish();
          resolve(data);
        },
        (err) => {
          running -= 1;
          if (done) return;
          errors.push(`${hostOf(url)}: ${err.message}`);
          if (next < urls.length) startNext();
          else if (running === 0) {
            finish();
            reject(new Error(errors.join('; ')));
          }
        },
      );
    };

    if (!urls.length) reject(new Error('No map servers are set'));
    else startNext();
  });
}

// ---- Which places are government hospitals ----

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// "\b" only works for English letters, so names are cleaned with normalize() and words are found
// between spaces instead. "phc" must be a whole word; "municipal*" may be the start of a longer word;
// "^gandhi hospital" must be at the start of a name. Several names are joined with "|" (see pad()).
const pad = (text) => ` ${normalize(text)} `;
function phraseTest(phrases) {
  const parts = phrases.map((phrase) => {
    const atStart = phrase.startsWith('^');
    const isStart = phrase.endsWith('*');
    const words = escapeRegex(normalize(phrase.slice(atStart ? 1 : 0, isStart ? -1 : undefined)));
    return `${atStart ? '(?:^|\\|)' : ''} ${words}${isStart ? '' : ' '}`;
  });
  const pattern = new RegExp(parts.join('|'));
  return (padded) => pattern.test(padded);
}

const PRIVATE_TYPE = /private|commercial|ngo|non.?profit|charit|religious|community|co-?operative|trust|corporate/;
// "public" is left out on purpose: on the map it often only means "open to the public", so it only counts
// when nobody is named as the operator (see looksGovernment).
const GOV_TYPE = /government|governmental|state|national|central|federal|municipal|cantonment|council|district/;
const RESTRICTED_TYPE = /military|army|defen[cs]e|police|railway/;
const NO_ACCESS = /^(private|no|members|customers)$/i;
// A doctor's own clinic, like operator "Dr. Satish".
const PERSON_OPERATOR = /^ (dr|doctor) /;

// Hospitals only for soldiers, police, railway staff or central government staff. They turn others away.
// ESI hospitals and cantonment hospitals stay in.
const RESTRICTED = phraseTest([
  'army', 'military', 'naval', 'navy', 'inhs', 'air force', 'airforce', 'armed forces', 'afmc', 'command hospital',
  'police', 'cghs', 'echs', 'railway*', 'bsf', 'crpf', 'cisf', 'itbp', 'ssb', 'assam rifles', 'coast guard',
  'defence', 'defense', 'सेना', 'पुलिस', 'रेलवे',
]);

const NOT_FOR_PEOPLE = phraseTest([
  'veterinary*', 'vet', 'animal*', 'pashu*', 'पशु*', 'cattle', 'pet clinic*', 'pet hospital*', 'pet care', 'bird*',
]);

// The app is about modern-medicine OPDs, so places that only offer AYUSH care are left out.
const AYUSH_ONLY = phraseTest([
  'ayurved*', 'homoeopath*', 'homeopath*', 'homoeo', 'unani', 'siddha', 'naturopath*', 'ayush',
  'आयुर्वेद*', 'होम्योपैथ*', 'होमियोपैथ*', 'यूनानी',
]);

const GOV_NAME = phraseTest([
  'govt', 'gov', 'government*', 'sarkari', 'rajkiya', 'rajakiya', 'shaskiya',
  'aiims', 'all india institute of medical sciences', 'esi', 'esic', 'esis', 'employees state insurance*',
  'civil hospital*', 'district hospital*', 'district headquarters hospital', 'district headquarter hospital',
  'district head quarters hospital', 'district general hospital', 'district combined hospital',
  'district women hospital', 'district women s hospital', 'zila hospital', 'zilla hospital',
  'sub district hospital', 'sub divisional hospital', 'subdivisional hospital', 'sub divisional civil hospital',
  'taluk hospital', 'taluka hospital', 'taluk headquarters hospital', 'taluk head quarters hospital',
  'area hospital', 'rural hospital',
  'primary health*', 'community health cent*', 'urban health cent*', 'urban primary health*', 'urban community health*',
  'health and wellness cent*', 'health wellness cent*', 'health sub cent*', 'sub health cent*',
  'phc', 'chc', 'uphc', 'upchc', 'uchc', 'ayushman arogya mandir', 'ayushman bharat*',
  'mohalla clinic', 'aam aadmi clinic', 'namma clinic', 'basti dawakhana', 'amma clinic', 'amma mini clinic',
  'mcd', 'mcw', 'ndmc', 'bbmp', 'ghmc', 'municipal*', 'cantonment',
  'pgimer', 'sgpgi*', 'post graduate institute of medical*', 'postgraduate institute of medical*', 'jipmer', 'nimhans',
  'सरकारी', 'राजकीय', 'शासकीय', 'जिला अस्पताल', 'जिला चिकित्सालय', 'जिल्हा रुग्णालय', 'उपजिल्हा रुग्णालय',
  'ग्रामीण रुग्णालय', 'सामुदायिक स्वास्थ्य*', 'प्राथमिक स्वास्थ्य*', 'नगर निगम', 'नगर पालिका', 'नगरपालिका',
  'महानगरपालिका', 'मोहल्ला क्लिनिक',
  'ಸರ್ಕಾರಿ', 'ಸರಕಾರಿ', 'அரசு', 'ప్రభుత్వ*', 'সরকারি', 'সরকারী', 'സർക്കാർ', 'ഗവൺമെന്റ്', 'સરકારી', 'ਸਰਕਾਰੀ', 'ସରକାରୀ',
]);

const GOV_OPERATOR = phraseTest([
  'govt', 'gov', 'government*', 'ministry*', 'municipal*', 'nagar nigam', 'nagar palika', 'mahanagar palika',
  'mahanagara palike', 'city corporation', 'corporation of*', 'esi', 'esic', 'esis', 'nhm', 'nrhm', 'nuhm',
  'national health mission', 'health department', 'department of health*', 'health and family welfare',
  'health family welfare', 'directorate*', 'dhs', 'aiims', 'zila parishad', 'zilla parishad', 'zila panchayat',
  'zilla panchayat', 'panchayat*', 'mcd', 'ndmc', 'bbmp', 'ghmc', 'bmc', 'mcgm', 'gnctd', 'state of*', 'सरकार',
]);
const GREATER_CORPORATION = / greater \S+ corporation /;

const KNOWN_NEAR_KM = 50;
const KNOWN_BY_CITY = CITIES.filter((city) => KNOWN_GOVERNMENT_HOSPITALS[city.key]).map((city) => ({
  lat: city.lat,
  lng: city.lng,
  test: phraseTest(KNOWN_GOVERNMENT_HOSPITALS[city.key]),
}));

// Distance in km. Good enough for the short distances used here.
const kmBetween = (lat1, lng1, lat2, lng2) => {
  const rad = Math.PI / 180;
  const x = (lng2 - lng1) * rad * Math.cos(((lat1 + lat2) / 2) * rad);
  const y = (lat2 - lat1) * rad;
  return Math.sqrt(x * x + y * y) * 6371;
};

const isKnownGovernment = (text, lat, lng) =>
  KNOWN_BY_CITY.some((city) => kmBetween(lat, lng, city.lat, city.lng) <= KNOWN_NEAR_KM && city.test(text));

// Makes a website link that is safe to show, adding "https://" when the map left it out.
const websiteUrl = (value) => {
  if (!value) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    return url.hostname.includes('.') ? url.href : null;
  } catch {
    return null;
  }
};
const isGovernmentWebsite = (url) => {
  if (!url) return false;
  const { hostname, pathname, search } = new URL(url);
  // Only a home page counts: some map entries link to a government document instead, such as Karnataka's
  // list of all recognised hospitals, private ones included.
  return /(^|\.)(gov|nic)\.in$/i.test(hostname) && /^\/((index|default|home)(\.\w+)?|en|hi)?\/?$/i.test(pathname) && !search;
};

function looksGovernment({ type, operator, text, lat, lng, website }) {
  // Only government bodies can get .gov.in and .nic.in addresses, so such a website beats a "private" tag,
  // which is sometimes wrong on the map (the Kidwai cancer hospital in Bengaluru is marked private).
  if (isGovernmentWebsite(website)) return true;
  if (PRIVATE_TYPE.test(type)) return false;
  if (isKnownGovernment(text, lat, lng)) return true;
  if (PERSON_OPERATOR.test(operator)) return false;
  return (
    GOV_TYPE.test(type) ||
    (/public/.test(type) && !operator.trim()) ||
    GOV_OPERATOR(operator) ||
    GREATER_CORPORATION.test(operator) ||
    GOV_NAME(operator) ||
    GOV_NAME(text)
  );
}

const CATEGORY_TESTS = [
  ['medical_college', phraseTest([
    'medical college*', 'medical sciences', 'institute*', 'aiims', 'pgi*', 'jipmer', 'university', 'gmc', 'gmch',
    'post graduate*', 'postgraduate*', 'मेडिकल कॉलेज', 'चिकित्सा महाविद्यालय', 'आयुर्विज्ञान*', 'संस्थान',
  ])],
  ['district', phraseTest([
    'district*', 'zila*', 'zilla*', 'civil hospital*', 'headquarters hospital', 'headquarter hospital', 'जिला*', 'जिल्हा*',
  ])],
  ['chc', phraseTest([
    'community health*', 'chc', 'upchc', 'uchc', 'sub district*', 'sub divisional*', 'subdivisional*', 'taluk', 'taluka',
    'area hospital', 'rural hospital', 'सामुदायिक*', 'उपजिल्हा*', 'ग्रामीण रुग्णालय',
  ])],
  ['uphc', phraseTest([
    'primary health*', 'urban primary*', 'phc', 'uphc', 'dispensary', 'dispensaries', 'wellness*', 'arogya*',
    'mohalla*', 'health cent*', 'health sub*', 'health post', 'polyclinic', 'clinic', 'dawakhana',
    'प्राथमिक*', 'औषधालय', 'डिस्पेंसरी', 'क्लिनिक',
  ])],
];

// Values of the map tag "healthcare:speciality" and the matching department in the app.
const SPECIALTY_TAGS = {
  general: 'general_medicine', internal: 'general_medicine', internal_medicine: 'general_medicine',
  general_medicine: 'general_medicine', cardiology: 'cardiology', cardiac_surgery: 'cardiology',
  endocrinology: 'diabetology', diabetology: 'diabetology', orthopaedics: 'orthopaedics', orthopedics: 'orthopaedics',
  ophthalmology: 'ophthalmology', dermatology: 'dermatology', dermatovenereology: 'dermatology',
  neurology: 'neurology', otolaryngology: 'ent', ent: 'ent', geriatrics: 'geriatrics', dentistry: 'dental',
  dental: 'dental', orthodontics: 'dental', oral_surgery: 'dental', dental_oral_maxillo_facial_surgery: 'dental',
  pulmonology: 'pulmonology', pneumology: 'pulmonology', nephrology: 'nephrology',
};

// Konkani is "kok" on OpenStreetMap.
const NAME_KEYS = LANGUAGES.filter((l) => l.code !== 'en').map((l) => [l.code, `name:${l.code === 'gom' ? 'kok' : l.code}`]);

const firstOf = (...values) => values.find((value) => typeof value === 'string' && value.trim())?.trim();
const firstListItem = (value) => value?.split(/[;,]/).map((part) => part.trim()).find(Boolean);

// Turns one place from OpenStreetMap into a hospital for our database, or null if it is not a
// government hospital that the public can use.
export function toHospitalDoc(element) {
  const tags = element?.tags ?? {};
  const lat = element?.lat ?? element?.center?.lat;
  const lng = element?.lon ?? element?.center?.lon;
  const name = firstOf(tags['name:en'], tags.name);
  if (!name || !Number.isFinite(lat) || !Number.isFinite(lng) || !element.type || !element.id) return null;

  const names = { en: name };
  for (const [code, key] of NAME_KEYS) {
    const value = firstOf(tags[key]);
    if (value) names[code] = value;
  }
  // Each name is checked on its own, so words from two different names never join up.
  const text = [name, tags.name, tags.official_name, tags.alt_name, tags.short_name, ...Object.values(names)]
    .filter(Boolean)
    .map(pad)
    .join('|');
  const type = `${tags['operator:type'] ?? ''} ${tags.ownership ?? ''}`.toLowerCase();
  const operator = pad(tags.operator ?? '');

  if (RESTRICTED_TYPE.test(type) || NO_ACCESS.test(tags.access ?? '')) return null;
  if (RESTRICTED(text) || RESTRICTED(operator) || NOT_FOR_PEOPLE(text) || AYUSH_ONLY(text)) return null;
  const website = websiteUrl(firstOf(tags.website, tags['contact:website']));
  if (!looksGovernment({ type, operator, text, lat, lng, website })) return null;

  const isCentre = tags.amenity === 'clinic' || tags.healthcare === 'centre' || tags.healthcare === 'clinic';
  const category = CATEGORY_TESTS.find(([, test]) => test(text))?.[0] ?? (isCentre ? 'uphc' : 'general');

  const specialties = new Set();
  for (const part of (tags['healthcare:speciality'] ?? '').split(/[;,]/)) {
    const id = SPECIALTY_TAGS[part.trim().toLowerCase().replace(/[\s-]+/g, '_')];
    if (id) specialties.add(id);
  }
  const fromName = matchSpecialty(tokenize(name));
  if (fromName && !fromName.fromSymptom) specialties.add(fromName.id);

  const address = {};
  const line = firstOf(tags['addr:full'], [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(', '));
  const locality = firstOf(tags['addr:suburb'], tags['addr:neighbourhood'], tags['addr:place']);
  const city = firstOf(tags['addr:city'], tags['addr:district']);
  const state = firstOf(tags['addr:state']);
  const pincode = (tags['addr:postcode'] ?? '').replace(/\s+/g, '');
  if (line) address.line = line;
  if (locality) address.locality = locality;
  if (city) address.city = city;
  if (state) address.state = state;
  if (/^\d{6}$/.test(pincode)) address.pincode = pincode;

  const slug = `osm-${element.type}-${element.id}`;
  return {
    _id: idFor(slug),
    slug,
    name,
    names,
    category,
    ownership: 'government',
    address,
    location: { type: 'Point', coordinates: [round6(lng), round6(lat)] },
    phone: firstListItem(firstOf(tags.phone, tags['contact:phone'], tags['contact:mobile'], tags.mobile)) ?? null,
    emergency24x7: tags.emergency === 'yes',
    specialties: [...specialties],
    facilities: [],
    notices: [],
    verification: { status: 'unverified', source: 'OpenStreetMap', lastVerifiedAt: null },
    isSample: false,
    source: 'openstreetmap',
    sourceRef: `${element.type}/${element.id}`,
    openingHours: firstOf(tags.opening_hours) ?? null,
    website,
  };
}

// ---- One entry per hospital ----

// Map entries that are only one part of a bigger hospital, like "NIMHANS OPD" or "Emergency Block".
const PART_WORDS = [
  'block', 'wing', 'ward', 'building', 'department', 'dept', 'screening', 'physiotherapy', 'casualty', 'emergency',
  'opd', 'out patient*', 'outpatient*', 'annexe', 'annex', 'entrance', 'reception', 'pharmacy', 'canteen', 'hostel',
  'quarters', 'mortuary', 'parking', 'blood bank', 'laboratory', 'lab', 'mri', 'mr pet', 'pet ct', 'pet scan',
  'ct scan', 'scan cent*', 'imaging', 'radiology', 'radiation', 'x ray', 'xray',
];
const PART_OF_HOSPITAL = phraseTest(PART_WORDS);
// ...unless the name also says it is a place of its own, like "Delhi Government Dispensary, H Block".
const OWN_PLACE = phraseTest([
  'hospital*', 'dispensary', 'dispensaries', 'clinic*', 'polyclinic*', 'phc', 'uphc', 'chc', 'health cent*',
  'health post', 'wellness cent*', 'nursing home', 'maternity*', 'sanatorium', 'chikitsalay*', 'aspatal', 'arogya*',
  'dawakhana', 'medical college*', 'medical cent*',
]);
// Words that do not tell two hospitals apart.
const COMMON_WORDS = new Set([
  'hospital', 'hospitals', 'government', 'govt', 'gov', 'general', 'centre', 'center', 'health', 'medical', 'clinic',
  'primary', 'urban', 'community', 'maternity', 'home', 'dispensary', 'institute', 'college', 'national', 'state',
  'district', 'city', 'new', 'old', 'the', 'and', 'for', 'care', 'multi', 'speciality', 'specialty', 'super',
  'sciences', 'research', 'memorial', 'associated', 'child', 'children', 'women', 'mother', 'welfare', 'sri', 'shri',
  'smt', 'late', 'road', 'nagar', 'esi', 'esic', 'employees', 'insurance', 'aam', 'aadmi', 'mohalla', 'phc', 'uphc',
  'chc', 'dgd', 'mcw', 'referral', 'referal', 'bbmp', 'mcd', 'ndmc', 'ghmc', 'bmc', 'municipal', 'corporation',
  'delhi', 'bangalore', 'bengaluru', 'mumbai', 'chennai', 'kolkata', 'hyderabad', 'lucknow', 'jaipur',
  ...PART_WORDS.flatMap((phrase) => normalize(phrase.replace('*', '')).split(' ')),
]);

const detailScore = (h) =>
  (h.phone ? 2 : 0) + (h.specialties?.length ? 1 : 0) + (h.address?.line ? 1 : 0) + (h.openingHours ? 1 : 0);

// The map often has the same hospital more than once (a point and an outline, or one entry per building).
// Keeps one entry per hospital, the one with the most details. The list must be sorted nearest first.
export function withoutRepeats(hospitals) {
  const entries = hospitals.map((hospital, index) => {
    const [lng, lat] = hospital.location.coordinates;
    const clean = normalize(hospital.name);
    return {
      hospital,
      index,
      lat,
      lng,
      compact: clean.replaceAll(' ', ''),
      words: new Set(clean.split(' ').filter((w) => w.length >= 3 && !COMMON_WORDS.has(w) && !/^\d+$/.test(w))),
      small: hospital.category === 'uphc',
      part: PART_OF_HOSPITAL(` ${clean} `) && !OWN_PLACE(` ${clean} `),
    };
  });
  const near = (a, b, km) => kmBetween(a.lat, a.lng, b.lat, b.lng) <= km;
  const sharesWord = (a, b) => [...a.words].some((w) => b.words.has(w));
  const sameWords = (a, b) =>
    a.words.size > 0 && a.words.size === b.words.size && [...a.words].every((w) => b.words.has(w));
  // The same name close by ("Government Hospital" only when very close), or two bigger hospitals right
  // next to each other with the same special words ("Lady Hardinge").
  const samePlace = (a, b) =>
    (a.compact === b.compact && near(a, b, a.words.size ? 1 : 0.3)) ||
    (!a.small && !b.small && sameWords(a, b) && near(a, b, 0.3));

  const groups = [];
  const join = (entry) => {
    const group = groups.find((members) => members.some((member) => samePlace(member, entry)));
    if (group) group.push(entry);
    else groups.push([entry]);
  };
  for (const entry of entries) if (!entry.part) join(entry);
  // A part ("NIMHANS OPD") is dropped when any whole hospital is close by, or one with the same special word
  // a little further away (big campuses); otherwise it stays.
  const wholes = groups.flat();
  const hasWhole = (part) =>
    wholes.some((whole) => near(whole, part, 0.5) || (sharesWord(whole, part) && near(whole, part, 1.5)));
  for (const entry of entries) if (entry.part && !hasWhole(entry)) join(entry);

  return groups
    .map((members) => members.reduce((best, entry) => (detailScore(entry.hospital) > detailScore(best.hospital) ? entry : best)))
    .sort((a, b) => a.index - b.index)
    .map((entry) => entry.hospital);
}

// ---- Saving and refreshing ----

const OPTIONAL_FIELDS = ['phone', 'openingHours', 'website'];

async function saveArea(area, docs) {
  const ops = docs.map(({ _id, ...doc }) => {
    const unset = {};
    for (const field of OPTIONAL_FIELDS) {
      if (doc[field] == null) {
        delete doc[field];
        unset[field] = '';
      }
    }
    const update = { $set: doc, $setOnInsert: { _id } };
    if (Object.keys(unset).length) update.$unset = unset;
    return { updateOne: { filter: { slug: doc.slug }, update, upsert: true } };
  });
  if (ops.length) await Hospital.bulkWrite(ops, { ordered: false });
  // Hospitals in this square that are no longer on the map (or no longer look like government ones).
  await Hospital.deleteMany({
    source: 'openstreetmap',
    slug: { $nin: docs.map((doc) => doc.slug) },
    'location.coordinates.0': { $gte: area.west, $lte: area.east },
    'location.coordinates.1': { $gte: area.south, $lte: area.north },
  });
  await HospitalArea.updateOne(
    { key: area.key },
    { $set: { ...area, fetchedAt: new Date(), found: docs.length, failedAt: null, lastError: null } },
    { upsert: true },
  );
}

// Downloads one square and returns the government hospitals found in it (nothing is saved).
export async function fetchAreaHospitals(area) {
  const data = await askOverpass(buildQuery(area));
  const bySlug = new Map();
  for (const element of data.elements) {
    const doc = toHospitalDoc(element);
    if (doc) bySlug.set(doc.slug, doc);
  }
  return [...bySlug.values()];
}

// Log lines never contain the person's location: searches are logged as "one map area".
async function runDownload(area, label = 'one map area') {
  const started = Date.now();
  try {
    const docs = await fetchAreaHospitals(area);
    await saveArea(area, docs);
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    console.log(`[hospitals] Saved ${docs.length} real government hospitals for ${label} (${seconds} s)`);
    return docs.length;
  } catch (err) {
    await HospitalArea.updateOne(
      { key: area.key },
      { $set: { ...area, failedAt: new Date(), lastError: String(err.message).slice(0, 300) } },
      { upsert: true },
    ).catch(() => {});
    console.warn(`[hospitals] Could not download real hospitals for ${label}: ${err.message}`);
    throw err;
  }
}

// Two searches in the same square share one download.
function download(area, label) {
  const running = inFlight.get(area.key);
  if (running) return running;
  const job = runDownload(area, label).finally(() => {
    if (inFlight.get(area.key) === job) inFlight.delete(area.key);
  });
  inFlight.set(area.key, job);
  job.catch(() => {});
  return job;
}

const isFresh = (saved, now = Date.now()) => Boolean(saved?.fetchedAt) && now - saved.fetchedAt.getTime() < REFRESH_MS;

// Makes sure the real hospitals around a point are in the database.
// Returns "ready", "loading" (still downloading), "unavailable" (the map servers failed) or "off".
export async function prepareArea(lat, lng) {
  if (!realHospitalsOn()) return 'off';
  const area = areaFor(lat, lng);
  const saved = await HospitalArea.findOne({ key: area.key }).lean();
  const now = Date.now();
  const failedRecently = Boolean(saved?.failedAt) && now - saved.failedAt.getTime() < RETRY_MS;
  if (saved?.fetchedAt) {
    if (!isFresh(saved, now) && !failedRecently) download(area).catch(() => {});
    return 'ready';
  }
  if (failedRecently && !inFlight.has(area.key)) return 'unavailable';

  const job = download(area);
  let timer;
  const waited = new Promise((resolve) => {
    timer = setTimeout(() => resolve('loading'), settings.waitMs);
    timer.unref?.();
  });
  try {
    return await Promise.race([job.then(() => 'ready', () => 'unavailable'), waited]);
  } finally {
    clearTimeout(timer);
  }
}

// Downloads the real hospitals around every city and area in our list, one at a time, after the
// server starts, so the first searches there are instant. Stops after two failures in a row.
export async function warmUpRealHospitals() {
  if (!realHospitalsOn()) return;
  const cityNames = new Map(CITIES.map((city) => [city.key, city.name]));
  const areas = new Map();
  for (const place of [...CITIES, ...LOCALITIES]) {
    const area = areaFor(place.lat, place.lng);
    const label = place.city ? `${place.name}, ${cityNames.get(place.city)}` : place.name;
    if (!areas.has(area.key)) areas.set(area.key, { area, label });
  }
  let failures = 0;
  for (const { area, label } of areas.values()) {
    if (isFresh(await HospitalArea.findOne({ key: area.key }).lean())) continue;
    try {
      await download(area, label);
      failures = 0;
    } catch {
      failures += 1;
      if (failures >= 2) {
        console.warn('[hospitals] Stopped downloading for now. Searches will try again, and use sample hospitals if needed.');
        return;
      }
    }
  }
}
