// Finding hospitals: by area, city, PIN code or the phone's location.
// The search itself runs on our own data in MongoDB, never inside an AI model.
// Real government hospitals come from OpenStreetMap (see realHospitalService.js). The sample hospitals
// are only a backup, for when the real data cannot be used.
import { Department, Hospital, OpdSchedule } from '../models/index.js';
import { notFound } from '../utils/errors.js';
import { directionsUrl, dialablePhone, escapeRegex, roundKm } from '../utils/text.js';
import { nowInIST } from '../utils/time.js';
import { geocode } from './geocodeService.js';
import { opdStatus } from './opdService.js';
import { findByPincode, findCity, findLocality, listCities, matchPlace, placeName } from './placeService.js';
import { REAL_KM, prepareArea, realHospitalsOn, withoutRepeats } from './realHospitalService.js';
import { getSpecialty, matchSpecialty, specialtyName } from './specialtyService.js';
import { tokenize } from './voice/normalize.js';

export const NEAR_KM = 25;
export const CITY_KM = 35;
export const WIDE_KM = 100;
const MAX_RESULTS = 10;
const REAL_CANDIDATES = 60;
// Online OPD registration run by the Government of India.
export const ORS_URL = 'https://ors.gov.in';

export const isObjectId = (value) => /^[a-f\d]{24}$/i.test(String(value));
export const isRealHospital = (hospital) => hospital?.source === 'openstreetmap';
const round6 = (n) => Math.round(n * 1e6) / 1e6;
const localName = (doc, lang) => (lang !== 'en' && doc.names?.[lang]) || doc.name;

// Map phone numbers are tidied so that "Call" works from a mobile. Sample hospitals' numbers are already tidy.
export function phoneOf(hospital) {
  if (!hospital?.phone) return null;
  if (!isRealHospital(hospital)) return hospital.phone;
  const [lng, lat] = hospital.location?.coordinates ?? [];
  return dialablePhone(hospital.phone, { lat, lng });
}

export function toCard(hospital, { lang = 'en', opd = null, specialty = null } = {}) {
  const [lng, lat] = hospital.location.coordinates;
  const real = isRealHospital(hospital);
  const phone = phoneOf(hospital);
  return {
    id: String(hospital._id),
    slug: hospital.slug,
    name: hospital.name,
    displayName: localName(hospital, lang),
    names: hospital.names ?? {},
    category: hospital.category,
    ownership: hospital.ownership,
    address: hospital.address ?? {},
    lat,
    lng,
    distanceKm: typeof hospital.distanceMeters === 'number' ? roundKm(hospital.distanceMeters / 1000) : null,
    phone,
    emergency24x7: Boolean(hospital.emergency24x7),
    specialties: hospital.specialties ?? [],
    facilities: hospital.facilities ?? [],
    isSample: Boolean(hospital.isSample),
    source: hospital.source ?? 'sample',
    // Only sample hospitals can be booked here (as a demo). Real ones are booked at the hospital or on ORS.
    bookable: !real,
    // Does the hospital list the department that was asked for? (null when none was asked for)
    specialtyListed: specialty ? (hospital.specialties ?? []).includes(specialty) : null,
    openingHours: hospital.openingHours ?? null,
    website: hospital.website ?? null,
    realBooking: real ? { hospitalPhone: phone, orsUrl: ORS_URL } : null,
    verification: hospital.verification ?? null,
    directionsUrl: directionsUrl(lat, lng),
    opdToday: opd,
  };
}

const opdSummary = (specialty, schedules, lang, now) => {
  const { status, today, next, days } = opdStatus(schedules, now);
  return { specialty, specialtyName: specialtyName(specialty, lang), status, today, next, days };
};

// Adds "is the OPD open today?" to each sample hospital (for the chosen department, or General Medicine).
// Real hospitals do not have OPD timings in our data, so theirs is null.
async function toCards(hospitals, { specialty, lang }) {
  if (!hospitals.length) return [];
  const opdSpecialty = specialty ?? 'general_medicine';
  const withOpd = hospitals.filter((h) => !isRealHospital(h));
  const schedules = withOpd.length
    ? await OpdSchedule.find({ hospital: { $in: withOpd.map((h) => h._id) }, specialty: opdSpecialty }).lean()
    : [];
  const byHospital = new Map();
  for (const schedule of schedules) {
    const key = String(schedule.hospital);
    if (!byHospital.has(key)) byHospital.set(key, []);
    byHospital.get(key).push(schedule);
  }
  const now = nowInIST();
  return hospitals.map((hospital) =>
    toCard(hospital, {
      lang,
      specialty,
      opd: isRealHospital(hospital)
        ? null
        : opdSummary(opdSpecialty, byHospital.get(String(hospital._id)) ?? [], lang, now),
    }),
  );
}

export const publicLocation = (location, lang = 'en') =>
  location && {
    type: location.type,
    key: location.key ?? null,
    name: placeName(location, lang) ?? location.name ?? null,
    cityName: location.cityName ?? null,
    pincode: location.pincode ?? null,
    lat: location.lat,
    lng: location.lng,
    approximate: Boolean(location.approximate),
  };

// A place from the list of areas/cities we know (no internet needed).
function knownLocation({ lat, lng, pincode, locality, city, placeName: givenName }) {
  if (Number.isFinite(lat) && Number.isFinite(lng)) return { type: 'coords', name: givenName ?? null, lat, lng };
  if (pincode) {
    const place = findByPincode(pincode);
    if (place) return place;
  }
  if (locality) {
    const place = findLocality(locality) ?? matchPlace(tokenize(locality));
    if (place) return place;
  }
  if (city) {
    const place = findCity(city) ?? matchPlace(tokenize(city));
    if (place) return place;
  }
  return null;
}

async function nearby(location, filter, radiusKm, limit = MAX_RESULTS) {
  return Hospital.aggregate([
    {
      $geoNear: {
        near: { type: 'Point', coordinates: [location.lng, location.lat] },
        key: 'location',
        distanceField: 'distanceMeters',
        maxDistance: radiusKm * 1000,
        spherical: true,
        query: filter,
      },
    },
    { $limit: limit },
  ]);
}

// With a department asked for: hospitals that list it first, then big hospitals before small health
// centres (each group nearest first). Without one: nearest first.
function rankReal(hospitals, specialty) {
  if (!specialty) return hospitals;
  const rank = (h) => (h.specialties?.includes(specialty) ? 0 : h.category === 'uphc' ? 2 : 1);
  return [...hospitals].sort((a, b) => rank(a) - rank(b));
}

// Real government hospitals near a place, or why there are none:
// "off", "loading", "unavailable" (the map servers failed) or "none_found".
async function realNearby(location, { specialty, category, maxDistanceKm }) {
  const state = await prepareArea(location.lat, location.lng).catch((err) => {
    console.warn(`[hospitals] Could not check the real hospital data: ${err.message}`);
    return 'unavailable';
  });
  if (state !== 'ready') return { hospitals: [], reason: state };
  const filter = { source: 'openstreetmap', ownership: 'government' };
  if (category) filter.category = category;
  const radiusKm = Math.min(maxDistanceKm ?? REAL_KM, REAL_KM);
  // Hospitals that list the department are fetched on their own too, in case many small centres are closer.
  const [nearest, listing] = await Promise.all([
    nearby(location, filter, radiusKm, REAL_CANDIDATES),
    specialty ? nearby(location, { ...filter, specialties: specialty }, radiusKm) : [],
  ]);
  const byId = new Map([...nearest, ...listing].map((h) => [String(h._id), h]));
  const found = withoutRepeats([...byId.values()].sort((a, b) => a.distanceMeters - b.distanceMeters));
  if (!found.length) return { hospitals: [], reason: 'none_found' };
  return { hospitals: rankReal(found, specialty).slice(0, MAX_RESULTS), radiusKm, reason: null };
}

export const sampleCityNames = (lang = 'en') => listCities(lang).map((city) => city.name);

export async function searchHospitals(params = {}) {
  const lang = params.lang ?? 'en';
  let specialty = params.specialty ?? null;
  let location = knownLocation(params);
  let nameFilter = null;
  let placeNotFound = false;

  if (!location && params.q) {
    const tokens = tokenize(params.q);
    location = matchPlace(tokens);
    // "eye hospital in Delhi": use both the place and the department.
    const fromWords = matchSpecialty(tokens);
    if (fromWords) specialty ??= fromWords.id;
    if (!location && !fromWords) {
      const byName = { name: new RegExp(escapeRegex(params.q.trim()), 'i'), isSample: true };
      const sampleNamed = await Hospital.exists(byName);
      // With real hospitals on, a typed name ("Safdarjung Hospital") is first looked up on the map, so the
      // real hospital and the ones around it are shown. A sample hospital with that name is the backup.
      if (!sampleNamed || realHospitalsOn()) location = await geocode({ query: params.q });
      if (!location && sampleNamed) nameFilter = byName;
      placeNotFound = !location && !nameFilter;
    }
  }
  if (!location && !params.q && (params.locality || params.city || params.pincode)) {
    const query = [params.locality, params.city].filter(Boolean).join(', ');
    location = query ? await geocode({ query }) : await geocode({ pincode: params.pincode });
    placeNotFound = !location;
  }

  const filter = { ownership: 'government' };
  if (params.category) filter.category = params.category;
  // Sample hospitals list all their departments. Real ones often list none, so they are never left out for it.
  const sampleFilter = { ...filter, isSample: true };
  if (specialty) sampleFilter.specialties = specialty;

  let hospitals = [];
  let radiusKm = null;
  let widened = false;
  let fallbackReason = null;
  if (placeNotFound) {
    hospitals = [];
  } else if (location) {
    const real = await realNearby(location, { specialty, category: params.category, maxDistanceKm: params.maxDistanceKm });
    if (real.hospitals.length) {
      hospitals = real.hospitals;
      radiusKm = real.radiusKm;
    } else {
      fallbackReason = real.reason;
      radiusKm = params.maxDistanceKm ?? (location.type === 'city' ? CITY_KM : NEAR_KM);
      hospitals = await nearby(location, sampleFilter, radiusKm);
      if (!hospitals.length && params.maxDistanceKm === undefined) {
        hospitals = await nearby(location, sampleFilter, WIDE_KM);
        if (hospitals.length) {
          widened = true;
          radiusKm = WIDE_KM;
        }
      }
    }
  } else {
    // No place: sample hospitals (by name, if one was typed).
    hospitals = await Hospital.find({ ...sampleFilter, ...nameFilter })
      .sort({ 'address.cityKey': 1, name: 1 })
      .limit(50)
      .lean();
  }

  const cards = await toCards(hospitals, { specialty, lang });
  const realCount = cards.filter((card) => card.source === 'openstreetmap').length;
  return {
    query: {
      specialty,
      specialtyName: specialty ? specialtyName(specialty, lang) : null,
      category: params.category ?? null,
      q: params.q ?? null,
    },
    location: publicLocation(location, lang),
    placeNotFound,
    radiusKm,
    widened,
    // Where the hospitals came from: "openstreetmap" (real), "sample", "mixed" or null (none found).
    dataSource: !cards.length ? null : realCount === cards.length ? 'openstreetmap' : realCount ? 'mixed' : 'sample',
    // Why sample hospitals were used near a place: "off", "loading", "unavailable", "none_found" (or null).
    fallbackReason,
    count: cards.length,
    hospitals: cards,
    sampleCities: cards.length ? [] : sampleCityNames(lang),
  };
}

export async function listHospitals({ city, category, specialty, lang = 'en' } = {}) {
  const filter = { isSample: true };
  if (city) {
    const place = findCity(city) ?? matchPlace(tokenize(city));
    filter['address.cityKey'] = place?.cityKey ?? '__none__';
  }
  if (category) filter.category = category;
  if (specialty) filter.specialties = specialty;
  const hospitals = await Hospital.find(filter).sort({ 'address.cityKey': 1, name: 1 }).limit(200).lean();
  const cards = await toCards(hospitals, { specialty, lang });
  return { count: cards.length, hospitals: cards };
}

export async function findHospitalDoc(idOrSlug) {
  const value = String(idOrSlug ?? '').trim();
  const hospital = isObjectId(value)
    ? await Hospital.findById(value).lean()
    : await Hospital.findOne({ slug: value.toLowerCase() }).lean();
  if (!hospital) throw notFound('We could not find this hospital.');
  return hospital;
}

function departmentViews(hospital, departments, schedules, lang) {
  const now = nowInIST();
  const order = new Map((hospital.specialties ?? []).map((id, i) => [id, i]));
  return [...departments]
    .sort((a, b) => (order.get(a.specialty) ?? 99) - (order.get(b.specialty) ?? 99))
    .map((department) => {
      const status = opdStatus(schedules.filter((s) => s.specialty === department.specialty), now);
      return {
        id: String(department._id),
        specialty: department.specialty,
        name: specialtyName(department.specialty, lang),
        icon: getSpecialty(department.specialty)?.icon ?? '🏥',
        location: department.location ?? null,
        notes: department.notes ?? null,
        opd: { specialty: department.specialty, specialtyName: specialtyName(department.specialty, lang), ...status },
      };
    });
}

async function loadDepartments(hospital, lang) {
  // Departments and OPD timings are only known for sample hospitals.
  if (isRealHospital(hospital)) return [];
  const [departments, schedules] = await Promise.all([
    Department.find({ hospital: hospital._id }).lean(),
    OpdSchedule.find({ hospital: hospital._id }).lean(),
  ]);
  return departmentViews(hospital, departments, schedules, lang);
}

const textIn = (text, lang) => text?.[lang] ?? text?.en ?? '';

export async function getHospitalDetails(idOrSlug, { lang = 'en' } = {}) {
  const hospital = await findHospitalDoc(idOrSlug);
  const departments = await loadDepartments(hospital, lang);
  const general = departments.find((d) => d.specialty === 'general_medicine') ?? departments[0];
  const opd = general
    ? { specialty: general.specialty, specialtyName: general.name, status: general.opd.status, today: general.opd.today, next: general.opd.next, days: general.opd.days }
    : null;
  return {
    ...toCard(hospital, { lang, opd }),
    notices: (hospital.notices ?? []).map((notice) => textIn(notice, lang)),
    departments,
  };
}

const hospitalHeader = (hospital, lang) => ({
  id: String(hospital._id),
  slug: hospital.slug,
  name: hospital.name,
  displayName: localName(hospital, lang),
  isSample: Boolean(hospital.isSample),
  source: hospital.source ?? 'sample',
  bookable: !isRealHospital(hospital),
  phone: phoneOf(hospital),
  openingHours: hospital.openingHours ?? null,
  realBooking: isRealHospital(hospital) ? { hospitalPhone: phoneOf(hospital), orsUrl: ORS_URL } : null,
});

export async function getDepartments(idOrSlug, { lang = 'en' } = {}) {
  const hospital = await findHospitalDoc(idOrSlug);
  const departments = await loadDepartments(hospital, lang);
  return {
    hospital: hospitalHeader(hospital, lang),
    departments: departments.map(({ opd, ...department }) => ({ ...department, opdDays: opd.days })),
  };
}

export async function getOpd(idOrSlug, { specialty, lang = 'en' } = {}) {
  const hospital = await findHospitalDoc(idOrSlug);
  let departments = await loadDepartments(hospital, lang);
  // Real hospitals: we do not know their OPD timings, so the app says so and gives their phone number.
  const opdKnown = !isRealHospital(hospital);
  if (specialty && opdKnown) {
    departments = departments.filter((d) => d.specialty === specialty);
    if (!departments.length) throw notFound(`This hospital has no ${specialtyName(specialty, 'en')} OPD.`);
  }
  return {
    hospital: hospitalHeader(hospital, lang),
    timezone: 'Asia/Kolkata',
    opdKnown,
    opd: departments.map((d) => ({ ...d.opd, icon: d.icon, location: d.location })),
  };
}

export const searchParamsFor = (location, { specialty, category } = {}) => {
  const params = {};
  if (specialty) params.specialty = specialty;
  if (category) params.category = category;
  if (location.type === 'locality') params.locality = location.key;
  else if (location.type === 'city') params.city = location.key;
  else if (location.type === 'pincode') params.pincode = location.pincode;
  else {
    params.lat = round6(location.lat);
    params.lng = round6(location.lng);
    if (location.name) params.placeName = location.name;
  }
  return params;
};
