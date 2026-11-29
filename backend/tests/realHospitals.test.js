// Real government hospitals from OpenStreetMap, with sample hospitals as the backup.
// A pretend map server stands in for Overpass, so these tests never use the internet.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { config } from '../config/env.js';
import { configureRealHospitals, toHospitalDoc, withoutRepeats } from '../services/realHospitalService.js';
import { dialablePhone } from '../utils/text.js';
import { addDays, nowInIST } from '../utils/time.js';
import { startTestServer, voiceClient } from './helpers.js';

const node = (id, lat, lon, tags) => ({ type: 'node', id, lat, lon, tags });
const way = (id, lat, lon, tags) => ({ type: 'way', id, center: { lat, lon }, tags });

// What the pretend map knows about.
const MAP = [
  // Around Karol Bagh, Delhi.
  node(101, 28.6386, 77.2378, {
    amenity: 'hospital',
    name: 'Guru Nanak Eye Centre',
    'operator:type': 'government',
    'healthcare:speciality': 'ophthalmology',
    phone: '+91 11 2323 4612; +91 11 2323 0000',
  }),
  node(102, 28.6383, 77.1895, { amenity: 'hospital', name: 'Sir Ganga Ram Hospital', 'operator:type': 'private' }),
  // A Delhi number written without its area code.
  node(103, 28.653, 77.19, { amenity: 'clinic', name: 'Delhi Government Dispensary Karol Bagh', phone: '23580679' }),
  node(104, 28.5985, 77.1569, { amenity: 'hospital', name: 'Army Hospital Research and Referral', operator: 'Indian Army' }),
  // No "government" tag, but on our list of known government hospitals in Delhi.
  way(105, 28.6262, 77.2005, { amenity: 'hospital', name: 'Ram Manohar Lohia Hospital' }),
  // Dadar, Mumbai.
  node(201, 19.0024, 72.8424, { amenity: 'hospital', name: 'KEM Hospital' }),
];

// Answers with the places inside the box that was asked for. It can also fail, or answer late.
// The address "/down" always fails, like a map server that is down.
const fake = { mode: 'ok', delayMs: 0, calls: 0, downCalls: 0, userAgent: null };

async function startMapServer() {
  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    if (req.url === '/down') {
      fake.downCalls += 1;
      return res.writeHead(503).end('down');
    }
    fake.calls += 1;
    fake.userAgent = req.headers['user-agent'];
    if (fake.mode === 'fail') return res.writeHead(500).end('busy');
    if (fake.delayMs) await delay(fake.delayMs);
    const query = new URLSearchParams(body).get('data') ?? '';
    const [south, west, north, east] = query.match(/\[bbox:([^\]]+)\]/)[1].split(',').map(Number);
    const elements = MAP.filter(({ lat, lon, center }) => {
      const point = center ?? { lat, lon };
      return point.lat >= south && point.lat <= north && point.lon >= west && point.lon <= east;
    });
    return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ elements }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server;
}

let api;
let mapServer;
let mapUrl;
before(async () => {
  mapServer = await startMapServer();
  mapUrl = `http://127.0.0.1:${mapServer.address().port}`;
  configureRealHospitals({
    enabled: true,
    overpassUrls: [`${mapUrl}/api/interpreter`],
    waitMs: 3000,
    staggerMs: 50,
    timeoutMs: 5000,
  });
  api = await startTestServer();
});
after(async () => {
  configureRealHospitals({ enabled: false });
  await api?.stop();
  if (mapServer) {
    mapServer.closeAllConnections();
    await new Promise((resolve) => mapServer.close(resolve));
  }
});

const names = (res) => res.body.hospitals.map((hospital) => hospital.name);
const register = async () => (await api.post('/api/users/register', { name: 'Test Person' })).body.id;

async function eyeCentre() {
  const res = await api.get('/api/hospitals/search?locality=karol_bagh&specialty=ophthalmology');
  assert.equal(res.body.hospitals[0]?.name, 'Guru Nanak Eye Centre');
  return res.body.hospitals[0];
}

describe('real hospitals', () => {
  it('shows real government hospitals from the map, and no sample ones', async () => {
    const res = await api.get('/api/hospitals/search?locality=karol_bagh&specialty=ophthalmology');
    assert.equal(res.status, 200);
    assert.equal(res.body.dataSource, 'openstreetmap');
    assert.equal(res.body.fallbackReason, null);
    // The one that lists the eye department first, then the big hospital, then the small dispensary
    // (which is the nearest). Private and army hospitals are left out.
    assert.deepEqual(names(res), [
      'Guru Nanak Eye Centre',
      'Ram Manohar Lohia Hospital',
      'Delhi Government Dispensary Karol Bagh',
    ]);
    assert.equal(fake.userAgent, config.realHospitals.userAgent);

    const [eye, big, small] = res.body.hospitals;
    assert.equal(eye.source, 'openstreetmap');
    assert.equal(eye.isSample, false);
    assert.equal(eye.bookable, false);
    assert.equal(eye.specialtyListed, true);
    assert.equal(eye.phone, '+91 11 2323 4612');
    assert.deepEqual(eye.realBooking, { hospitalPhone: '+91 11 2323 4612', orsUrl: 'https://ors.gov.in' });
    assert.equal(eye.opdToday, null);
    assert.equal(big.specialtyListed, false);
    assert.equal(small.category, 'uphc');
    // Written so that it also works when dialled from a mobile.
    assert.equal(small.phone, '011-23580679');
    assert.equal(small.realBooking.hospitalPhone, '011-23580679');

    // Without a department: nearest first, from the saved copy (the map is not asked again).
    const calls = fake.calls;
    const nearMe = await api.get('/api/hospitals/search?lat=28.6519&lng=77.1909');
    assert.deepEqual(names(nearMe), [
      'Delhi Government Dispensary Karol Bagh',
      'Ram Manohar Lohia Hospital',
      'Guru Nanak Eye Centre',
    ]);
    assert.equal(fake.calls, calls);
  });

  it('gives the real ways to book, and never makes a demo booking for a real hospital', async () => {
    const { id } = await eyeCentre();
    const details = await api.get(`/api/hospitals/${id}`);
    assert.equal(details.status, 200);
    assert.deepEqual(details.body.departments, []);
    assert.equal(details.body.bookable, false);
    assert.equal(details.body.realBooking.orsUrl, 'https://ors.gov.in');

    const opd = await api.get(`/api/hospitals/${id}/opd?specialty=cardiology`);
    assert.equal(opd.status, 200);
    assert.equal(opd.body.opdKnown, false);
    assert.deepEqual(opd.body.opd, []);
    assert.equal(opd.body.hospital.phone, '+91 11 2323 4612');

    const slots = await api.get(`/api/appointments/slots?hospitalId=${id}&specialty=ophthalmology`);
    assert.equal(slots.status, 400);
    assert.equal(slots.body.code, 'BOOKING_NOT_AVAILABLE');

    const booking = await api.post('/api/appointments', {
      userId: await register(),
      hospitalId: id,
      specialty: 'ophthalmology',
      date: addDays(nowInIST().date, 1),
      time: '10:00',
      patient: { name: 'Asha Devi', age: 70 },
    });
    assert.equal(booking.status, 400);
    assert.equal(booking.body.code, 'BOOKING_NOT_AVAILABLE');
  });

  it('voice: says they are real hospitals, gives the phone number and the real ways to book', async () => {
    const { id } = await eyeCentre();
    const voice = voiceClient(api);
    let reply = await voice.say('eye hospital in Karol Bagh');
    const shown = reply.actions.find((action) => action.type === 'SHOW_HOSPITALS');
    assert.equal(shown.hospitalIds[0], id);
    assert.match(reply.reply.text, /listed for 1 of them/);
    // Not "the nearest", because the dispensary is nearer.
    assert.match(reply.reply.text, /The first one is Guru Nanak Eye Centre/);
    assert.match(reply.reply.text, /real hospitals from a public map/);

    reply = await voice.say('book the first one');
    assert.deepEqual(reply.actions, [{ type: 'OPEN_HOSPITAL', hospitalId: id, specialty: null }]);
    assert.match(reply.reply.text, /cannot book Guru Nanak Eye Centre/);
    assert.match(reply.reply.text, /\+91 11 2323 4612/);
    assert.match(reply.reply.text, /ors\.gov\.in/);

    reply = await voice.say('OPD timings');
    assert.equal(reply.actions[0].type, 'SHOW_OPD');
    assert.match(reply.reply.text, /do not have the OPD timings/);

    // Even on the booking screen (for example from an old link), nothing gets booked.
    voice.screen = { name: 'booking', hospitalId: id, form: {} };
    reply = await voice.say('cardiology');
    assert.equal(reply.data?.booking, undefined);
    assert.match(reply.reply.text, /cannot book/);

    const hindi = voiceClient(api, { language: 'hi' });
    reply = await hindi.say('मुझे करोल बाग में आंखों का अस्पताल दिखाओ');
    assert.match(reply.reply.text, /असली अस्पताल/);
  });

  it('voice: reads out a phone number that also works from a mobile', async () => {
    const voice = voiceClient(api);
    await voice.say('government hospitals in Karol Bagh');
    const reply = await voice.say('open the first one');
    assert.equal(reply.actions[0]?.type, 'OPEN_HOSPITAL');
    assert.match(reply.reply.text, /Delhi Government Dispensary Karol Bagh/);
    assert.match(reply.reply.text, /011-23580679/);
  });
});

describe('sample hospitals as the backup', () => {
  it('uses sample hospitals when the map server fails, says so, and does not ask again straight away', async () => {
    fake.mode = 'fail';
    try {
      const calls = fake.calls;
      const res = await api.get('/api/hospitals/search?locality=jayanagar&specialty=cardiology');
      assert.equal(res.status, 200);
      assert.equal(res.body.dataSource, 'sample');
      assert.equal(res.body.fallbackReason, 'unavailable');
      assert.ok(res.body.count > 0);
      assert.ok(res.body.hospitals.every((hospital) => hospital.isSample && hospital.bookable));
      assert.equal(fake.calls, calls + 1);

      const reply = await voiceClient(api).say('heart hospital in Jayanagar');
      assert.match(reply.reply.text, /could not get real hospital details/);
      assert.equal(fake.calls, calls + 1);
    } finally {
      fake.mode = 'ok';
    }
  });

  it('tries the next map server when one is down, and uses samples when there is no real hospital', async () => {
    configureRealHospitals({ overpassUrls: [`${mapUrl}/down`, `${mapUrl}/api/interpreter`] });
    try {
      const res = await api.get('/api/hospitals/search?city=chennai');
      assert.equal(fake.downCalls, 1);
      assert.equal(res.body.fallbackReason, 'none_found');
      assert.equal(res.body.dataSource, 'sample');
    } finally {
      configureRealHospitals({ overpassUrls: [`${mapUrl}/api/interpreter`] });
    }
  });

  it('shows sample hospitals while the real ones are loading, then the real ones', async () => {
    configureRealHospitals({ waitMs: 100 });
    fake.delayMs = 1500;
    try {
      const url = '/api/hospitals/search?lat=19.0176&lng=72.8562';
      let res = await api.get(url);
      assert.equal(res.body.fallbackReason, 'loading');
      assert.ok(res.body.count > 0);
      assert.ok(res.body.hospitals.every((hospital) => hospital.isSample));

      const voice = voiceClient(api);
      await voice.say('hospital near me');
      const reply = await voice.event({ type: 'LOCATION', lat: 19.0176, lng: 72.8562 });
      assert.match(reply.reply.text, /still loading/);

      for (let i = 0; i < 50 && res.body.dataSource !== 'openstreetmap'; i += 1) {
        await delay(100);
        res = await api.get(url);
      }
      assert.equal(res.body.dataSource, 'openstreetmap');
      assert.deepEqual(names(res), ['KEM Hospital']);
    } finally {
      configureRealHospitals({ waitMs: 3000 });
      fake.delayMs = 0;
    }
  });
});

describe('which map places are kept', () => {
  const DELHI = { lat: 28.6, lon: 77.2 };
  const MUMBAI = { lat: 19.07, lon: 72.88 };
  let nextId = 1;
  const place = (tags, where = DELHI) => {
    nextId += 1;
    return toHospitalDoc({ type: 'node', id: nextId, ...where, tags: { amenity: 'hospital', ...tags } });
  };
  const kept = (tags, where) => place(tags, where) !== null;

  it('keeps government hospitals, and leaves out private, army, railway, animal and AYUSH-only ones', () => {
    assert.ok(kept({ name: 'Sector 10 Hospital', 'operator:type': 'government' }));
    assert.ok(kept({ name: 'Government Hospital Sector 10' }));
    assert.ok(kept({ name: 'Sharma Memorial Hospital', 'operator:type': 'public' }));
    assert.equal(kept({ name: 'City Hospital' }), false);
    assert.equal(kept({ name: 'Govt Hospital', 'operator:type': 'private' }), false);
    // "public" with a doctor as the operator is a private clinic.
    assert.equal(kept({ name: 'Sharma Memorial Hospital', 'operator:type': 'public', operator: 'Dr. Sharma' }), false);
    assert.equal(kept({ name: 'Military Hospital', 'operator:type': 'government' }), false);
    assert.equal(kept({ name: 'Northern Railway Central Hospital', 'operator:type': 'government' }), false);
    assert.equal(kept({ name: 'Government Hospital', access: 'private' }), false);
    assert.equal(kept({ name: 'Government Veterinary Hospital' }), false);
    assert.equal(kept({ name: 'Government Ayurvedic Hospital' }), false);
  });

  it('uses the list of known government hospitals only near their own city', () => {
    assert.ok(kept({ name: 'Safdarjung Hospital' }));
    assert.equal(kept({ name: 'Safdarjung Hospital' }, MUMBAI), false);
    assert.equal(kept({ name: 'Safdarjung Hospital', 'operator:type': 'private' }), false);
  });

  it('trusts a government website home page over a "private" tag, but not a link to a document', () => {
    assert.ok(kept({ name: 'State Cancer Institute', 'operator:type': 'private', website: 'www.sci.nic.in' }));
    assert.equal(
      kept({ name: 'State Cancer Institute', 'operator:type': 'private', website: 'https://health.nic.in/list.pdf' }),
      false,
    );
  });

  it('reads the departments, the kind of place and the first phone number', () => {
    const eye = place({ name: 'Government Eye Hospital', 'healthcare:speciality': 'cardiology;ENT', phone: '011-1234567, 011-7654321' });
    assert.deepEqual(eye.specialties.sort(), ['cardiology', 'ent', 'ophthalmology']);
    assert.equal(eye.phone, '011-1234567');
    assert.equal(eye.isSample, false);
    assert.equal(place({ amenity: 'clinic', name: 'Delhi Government Dispensary' }).category, 'uphc');
    assert.equal(place({ name: 'Government Medical College Hospital' }).category, 'medical_college');
    assert.equal(place({ name: 'District Hospital' }).category, 'district');
  });
});

describe('phone numbers that work from a mobile', () => {
  const DELHI = { lat: 28.6519, lng: 77.1909 };
  const PATNA = { lat: 25.5941, lng: 85.1376 };

  it('adds the missing area code or 0 to landline numbers', () => {
    assert.equal(dialablePhone('1123363728', DELHI), '01123363728');
    assert.equal(dialablePhone('23580679', DELHI), '011-23580679');
    assert.equal(dialablePhone('2658 8500', { lat: 19.07, lng: 72.88 }), '022-2658 8500');
    assert.equal(dialablePhone('91 11 2323 4612', DELHI), '+91 11 2323 4612');
    assert.equal(dialablePhone('Tel: 23580679; 23580680', DELHI), '011-23580679');
  });

  it('leaves alone numbers that already work, or that it cannot be sure about', () => {
    assert.equal(dialablePhone('+91 11 2323 4612', DELHI), '+91 11 2323 4612');
    assert.equal(dialablePhone('011-2362 2498', DELHI), '011-2362 2498');
    assert.equal(dialablePhone('98765 43210', DELHI), '98765 43210');
    assert.equal(dialablePhone('1800-180-1104', DELHI), '1800-180-1104');
    assert.equal(dialablePhone('108', DELHI), '108');
    // Far from the big cities, the area code is not known.
    assert.equal(dialablePhone('23580679', PATNA), '23580679');
    assert.equal(dialablePhone('23580679'), '23580679');
    assert.equal(dialablePhone(''), null);
  });
});

describe('one entry per hospital', () => {
  const doc = (name, lat, lng, extra = {}) => ({ name, category: 'general', location: { coordinates: [lng, lat] }, ...extra });

  it('joins map entries for the same hospital, keeping the one with the most details', () => {
    const point = doc('NIMHANS', 12.9406, 77.596);
    const outline = doc('NIMHANS', 12.9412, 77.5966, { phone: '080 2699 5000' });
    const opdBlock = doc('NIMHANS OPD Block', 12.9415, 77.5958);
    assert.deepEqual(withoutRepeats([point, outline, opdBlock]), [outline]);
  });

  it('keeps places of their own, and hospitals with the same name that are apart', () => {
    const dispensary = doc('Delhi Government Dispensary H Block', 28.6, 77.2, { category: 'uphc' });
    const first = doc('Government Hospital', 28.62, 77.2);
    const second = doc('Government Hospital', 28.6254, 77.2);
    assert.deepEqual(withoutRepeats([dispensary, first, second]), [dispensary, first, second]);
  });
});
