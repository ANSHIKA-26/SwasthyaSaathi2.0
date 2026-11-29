// Puts the sample hospitals, departments and OPD timings into the database.
// Safe to run many times: it only rewrites the data when the sample data in the code has changed.
import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { CITIES, LOCALITIES } from '../data/places.js';
import {
  CATEGORY_NAMES,
  COMMON_NOTICES,
  FACILITIES_BY_CATEGORY,
  OPD_PATTERNS,
  SAMPLE_HOSPITALS,
} from '../data/sampleHospitals.js';
import { DataSource, Department, Hospital, OpdSchedule } from '../models/index.js';
import { fromMinutes, toMinutes } from '../utils/time.js';

const SEED_KEY = 'sample_data';
const FLOORS = ['Ground floor', 'First floor', 'Second floor'];
const EMERGENCY_CATEGORIES = new Set(['medical_college', 'district', 'general']);

export const DATA_SOURCES = [
  {
    key: 'openstreetmap',
    name: 'OpenStreetMap (Overpass and Nominatim)',
    description:
      'Real government hospitals near the person, and places that are not in our list of areas. Free, no key needed. Volunteers add this data, so phone numbers, departments and timings may be missing or old.',
    url: 'https://www.openstreetmap.org/copyright',
    license: 'ODbL 1.0',
    attribution: '© OpenStreetMap contributors',
    status: 'active',
  },
  {
    key: 'sample',
    name: 'SwasthyaSaathi sample hospitals',
    description:
      'Made-up hospitals, used only when real hospitals cannot be loaded or none are found. The areas, PIN codes and map points are real; the hospitals, departments and OPD timings are not. Demo bookings work only for these.',
    license: 'Demo data',
    attribution: 'SwasthyaSaathi team',
    status: 'active',
  },
  {
    key: 'hfr',
    name: 'Health Facility Registry (ABDM)',
    description: 'The official list of health facilities in India. Planned: needs approval from ABDM.',
    url: 'https://facility.abdm.gov.in',
    status: 'planned',
  },
  {
    key: 'data_gov_in',
    name: 'Open Government Data Platform India',
    description: 'Public hospital directory datasets. Planned: needs a free data.gov.in key.',
    url: 'https://data.gov.in',
    license: 'GODL-India',
    status: 'planned',
  },
];

// The same hospital always gets the same id, so links keep working after re-seeding.
export const idFor = (slug) =>
  new mongoose.Types.ObjectId(createHash('sha1').update(slug).digest('hex').slice(0, 24));
const round6 = (n) => Math.round(n * 1e6) / 1e6;

export function buildSampleData() {
  const cityByKey = new Map(CITIES.map((city) => [city.key, city]));
  const localityByKey = new Map(LOCALITIES.map((locality) => [locality.key, locality]));
  const hospitals = [];
  const departments = [];
  const schedules = [];

  SAMPLE_HOSPITALS.forEach((entry, index) => {
    const locality = localityByKey.get(entry.locality);
    if (!locality) throw new Error(`Unknown sample area: ${entry.locality}`);
    const city = cityByKey.get(locality.city);
    const slug = `${entry.category}-${entry.locality}`.replaceAll('_', '-');
    const _id = idFor(slug);
    const title = CATEGORY_NAMES[entry.category];
    const name = `${title.en}, ${locality.name}`;

    hospitals.push({
      _id,
      slug,
      name,
      names: { en: name, hi: `${title.hi}, ${locality.names?.hi ?? locality.name}` },
      category: entry.category,
      ownership: 'government',
      address: {
        locality: locality.name,
        localityKey: locality.key,
        city: city.name,
        cityKey: city.key,
        state: city.state,
        pincode: locality.pincode,
      },
      location: {
        type: 'Point',
        coordinates: [round6(locality.lng + entry.offset[1]), round6(locality.lat + entry.offset[0])],
      },
      emergency24x7: EMERGENCY_CATEGORIES.has(entry.category),
      specialties: entry.specialties,
      facilities: FACILITIES_BY_CATEGORY[entry.category],
      notices: COMMON_NOTICES,
      verification: { status: 'sample', source: 'sample', lastVerifiedAt: null },
      isSample: true,
      source: 'sample',
    });

    entry.specialties.forEach((specialty, i) => {
      const floor = Math.floor(i / 3) % FLOORS.length;
      departments.push({
        hospital: _id,
        specialty,
        location: `Block ${'ABC'[i % 3]}, ${FLOORS[floor]}, Room ${floor * 100 + 11 + i}`,
      });
      const pattern = OPD_PATTERNS[specialty];
      // Every second hospital runs its OPD one day later, so not all hospitals look the same.
      const days = index % 2 === 1 ? pattern.days.map((d) => (d % 6) + 1) : pattern.days;
      for (const weekday of new Set(days)) {
        schedules.push({
          hospital: _id,
          specialty,
          weekday,
          opensAt: pattern.opensAt,
          closesAt: pattern.closesAt,
          registrationFrom: fromMinutes(toMinutes(pattern.opensAt) - 60),
          registrationUntil: fromMinutes(toMinutes(pattern.closesAt) - 60),
          slotMinutes: 30,
          capacityPerSlot: 4,
        });
      }
    });
  });
  return { hospitals, departments, schedules };
}

async function saveDataSources() {
  await DataSource.bulkWrite(
    DATA_SOURCES.map((source) => ({
      updateOne: { filter: { key: source.key }, update: { $set: source }, upsert: true },
    })),
  );
}

export async function seedAll({ force = false } = {}) {
  await saveDataSources();
  const data = buildSampleData();
  const version = createHash('sha1').update(JSON.stringify(data)).digest('hex');
  const meta = mongoose.connection.db.collection('app_meta');
  const saved = await meta.findOne({ _id: SEED_KEY });
  const sampleCount = await Hospital.countDocuments({ isSample: true });
  if (!force && saved?.version === version && sampleCount === data.hospitals.length) {
    return { skipped: true, hospitals: sampleCount };
  }

  const ids = data.hospitals.map((hospital) => hospital._id);
  await Hospital.bulkWrite(
    data.hospitals.map((hospital) => ({
      replaceOne: { filter: { _id: hospital._id }, replacement: hospital, upsert: true },
    })),
  );
  const stale = await Hospital.find({ isSample: true, _id: { $nin: ids } }).distinct('_id');
  const touched = [...ids, ...stale];
  await Promise.all([
    Hospital.deleteMany({ _id: { $in: stale } }),
    Department.deleteMany({ hospital: { $in: touched } }),
    OpdSchedule.deleteMany({ hospital: { $in: touched } }),
  ]);
  await Department.insertMany(data.departments);
  await OpdSchedule.insertMany(data.schedules);
  await meta.updateOne({ _id: SEED_KEY }, { $set: { version, seededAt: new Date() } }, { upsert: true });
  return {
    skipped: false,
    hospitals: data.hospitals.length,
    departments: data.departments.length,
    schedules: data.schedules.length,
  };
}
