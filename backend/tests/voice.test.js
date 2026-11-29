// Understanding sentences (no database needed).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sanitizeActions } from '../services/navigationService.js';
import { understand } from '../services/voice/intentService.js';
import { chooseReplyLanguage } from '../services/voice/languageService.js';
import { renderParts } from '../services/voice/messages.js';
import { decodeWav, findSpeech } from '../utils/wav.js';

const TODAY = '2026-11-28'; // a Saturday
const IDS = ['a46e202437edae7b6fcb5d32', 'd0a35f2841d593515587460d', '6b967c7c363273d4acba5ca5'];
const results = { screen: { name: 'results', resultIds: IDS } };
const booking = (step, extra = {}) => ({ screen: { name: 'booking', step, hospitalId: IDS[0], ...extra } });

describe('understanding what people say', () => {
  const cases = [
    // [sentence, context, intent, entities that must be found]
    ['I have a heart problem, find a hospital', {}, 'SEARCH_HOSPITAL', { specialty: 'cardiology' }],
    ['Jayanagar', { state: { pending: { type: 'location' } } }, 'PROVIDE_LOCATION', { place: 'jayanagar' }],
    ['open the second one', results, 'SELECT_RESULT', { ordinal: 2 }],
    ['dusra wala', results, 'SELECT_RESULT', { ordinal: 2 }],
    ['OPD timings', {}, 'OPD_TIMINGS', {}],
    ['book appointment', {}, 'BOOK_APPOINTMENT', {}],
    ['haan', booking('review', { awaiting: 'confirm' }), 'CONFIRM', {}],
    ['nahi', booking('review', { awaiting: 'confirm' }), 'CANCEL', {}],
    ['seene mein dard aur saans nahi aa rahi', {}, 'EMERGENCY', {}],
    ['chest is tight and I feel dizzy', {}, 'EMERGENCY', {}],
    ['my chest feels tight', {}, 'SEARCH_HOSPITAL', { specialty: 'cardiology' }],
    ['I feel dizzy', {}, 'SEARCH_HOSPITAL', { specialty: 'neurology' }],
    ['my knees hurt', {}, 'SEARCH_HOSPITAL', { specialty: 'orthopaedics' }],
    ['seene mein dard hai', { state: { pending: { type: 'location' } } }, 'SEARCH_HOSPITAL', { specialty: 'cardiology', placeQuery: undefined }],
    ['जोड़ों में दर्द है', { state: { pending: { type: 'location' } } }, 'SEARCH_HOSPITAL', { specialty: 'orthopaedics', placeQuery: undefined }],
    ['hospital in Sundar Nagar', {}, 'SEARCH_HOSPITAL', { placeQuery: 'sundar nagar' }],
    ['Sundar Nagar ke paas hospital', {}, 'SEARCH_HOSPITAL', { placeQuery: 'sundar nagar' }],
    // Whisper's spelling. "paas ka hospital" means "a nearby hospital", not "near the words before it".
    ['मुझे दिल की बिमारी है, पास का सरकारी अस्पताल बताईए', {}, 'SEARCH_HOSPITAL', { specialty: 'cardiology', placeQuery: undefined, nearMe: true }],
    ['मुझे आंखों का अस्पताल दिखाओ दिल्ली में', {}, 'SEARCH_HOSPITAL', { specialty: 'ophthalmology', place: 'delhi' }],
    ['हिंदी में बात करो', {}, 'CHANGE_LANGUAGE', { language: 'hi' }],
    ['kal subah 10 baje', booking('date'), 'FILL_FIELD', { date: '2026-11-29', time: '10:00' }],
    ['15 January 2020', booking('date'), 'FILL_FIELD', { date: '2020-01-15' }],
    ['January 15 2027', booking('date'), 'FILL_FIELD', { date: '2027-01-15', pincode: undefined }],
    ['raat 3 baje', booking('time'), 'FILL_FIELD', { time: '03:00' }],
    ['raat 9 baje', booking('time'), 'FILL_FIELD', { time: '21:00' }],
    ['my number is 98765 43210', booking('details'), 'FILL_FIELD', { phone: '9876543210' }],
    ['the first one', booking('date', { options: ['2026-12-02', '2026-12-04'] }), 'SELECT_OPTION', { ordinal: 1 }],
    ['hospitals near 560011', {}, 'SEARCH_HOSPITAL', { pincode: '560011', place: 'jayanagar' }],
    ['hospital near me', {}, 'SEARCH_HOSPITAL', { nearMe: true }],
    ['what should I carry', {}, 'VISIT_GUIDANCE', {}],
    ['cancel my appointment', {}, 'CANCEL_APPOINTMENT', {}],
    ['मेरी अपॉइंटमेंट रद्द करो', {}, 'CANCEL_APPOINTMENT', {}],
    // After "Shall I cancel it?": "cancel" means yes, and a "no" word always keeps it.
    ['cancel kar do na', { state: { pending: { type: 'cancel_confirm' } } }, 'CONFIRM', {}],
    ["no, don't cancel", { state: { pending: { type: 'cancel_confirm' } } }, 'CANCEL', {}],
    ['the second one', { state: { pending: { type: 'cancel_choice' } } }, 'CANCEL_APPOINTMENT', { ordinal: 2 }],
    // On the booking summary, "cancel" still means "do not book".
    ['cancel', booking('review', { awaiting: 'confirm' }), 'CANCEL', {}],
    ['blah blah', {}, 'UNKNOWN', {}],
  ];

  for (const [text, context, intent, expected] of cases) {
    it(`"${text}" -> ${intent}`, () => {
      const result = understand(text, { today: TODAY, ...context });
      assert.equal(result.intent, intent);
      for (const [key, value] of Object.entries(expected)) {
        const found = result.entities[key];
        const actual = key === 'place' ? found?.key : key === 'specialty' ? found?.id : found;
        assert.equal(actual, value, `entity ${key}`);
      }
    });
  }

  it('notices Hindi letters, and replies in the chosen language when it shares the script', () => {
    assert.equal(understand('मुझे अस्पताल चाहिए', { today: TODAY }).detectedLanguage, 'hi');
    assert.equal(chooseReplyLanguage('mr', 'hi'), 'mr');
    assert.equal(chooseReplyLanguage('en', 'hi'), 'hi');
  });
});

describe('screen actions from voice', () => {
  it('keeps only known actions with valid values', () => {
    const clean = sanitizeActions([
      { type: 'NAVIGATE', screen: 'home' },
      { type: 'NAVIGATE', screen: 'admin' },
      { type: 'RUN_CODE', code: 'alert(1)' },
      { type: 'OPEN_HOSPITAL', hospitalId: 'not-an-id' },
      { type: 'FILL_FIELD', field: 'phone', value: '12345' },
      { type: 'FILL_FIELD', field: 'age', value: 70 },
      { type: 'CHANGE_LANGUAGE', language: 'ta' },
    ]);
    assert.deepEqual(clean, [
      { type: 'NAVIGATE', screen: 'home' },
      { type: 'FILL_FIELD', field: 'age', value: 70 },
      { type: 'CHANGE_LANGUAGE', language: 'ta' },
    ]);
  });
});

describe('reply text', () => {
  it('fills in names, dates and times in Hindi', () => {
    const text = renderParts(
      [{ key: 'got_date_time', params: { date: '2026-12-02', time: '09:30' } }],
      'hi',
    );
    assert.match(text, /दिसंबर/);
    assert.match(text, /सुबह साढ़े 9 बजे/);
    assert.doesNotMatch(text, /\{/);
  });
});

// A small WAV recording with 16-bit numbers. value(seconds, channel) gives each number (-1 to 1).
function makeWav(channels, rate, seconds, value) {
  const frames = Math.round(rate * seconds);
  const data = Buffer.alloc(frames * channels * 2);
  for (let i = 0; i < frames; i += 1) {
    for (let channel = 0; channel < channels; channel += 1) {
      data.writeInt16LE(Math.round(value(i / rate, channel) * 32767), (i * channels + channel) * 2);
    }
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVEfmt ', 8, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * channels * 2, 28);
  header.writeUInt16LE(channels * 2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

describe('voice recordings', () => {
  it('turns a 48 kHz stereo recording into 16 kHz mono', () => {
    const samples = decodeWav(makeWav(2, 48000, 1, (_seconds, channel) => (channel === 0 ? 0.5 : 0.1)));
    assert.equal(samples.length, 16000);
    assert.ok(Math.abs(samples[100] - 0.3) < 0.001);
  });

  it('refuses recordings it cannot read, or that are too long', () => {
    assert.throws(() => decodeWav(Buffer.from('this is some text and not a recording at all')), { code: 'BAD_AUDIO' });
    const compressed = makeWav(1, 16000, 1, () => 0);
    compressed.writeUInt16LE(2, 20);
    assert.throws(() => decodeWav(compressed), { code: 'BAD_AUDIO' });
    assert.throws(() => decodeWav(makeWav(1, 8000, 31, () => 0)), { code: 'AUDIO_TOO_LONG' });
  });

  it('finds the spoken part and ignores silence', () => {
    assert.equal(findSpeech(decodeWav(makeWav(1, 16000, 2, () => 0))), null);
    // Sound only from 1.0 s to 1.5 s: keep that part plus 0.3 s on each side.
    const sound = (seconds) => (seconds >= 1 && seconds < 1.5 ? 0.3 * Math.sin(2 * Math.PI * 220 * seconds) : 0);
    const speech = findSpeech(decodeWav(makeWav(1, 16000, 2, sound)));
    assert.ok(Math.abs(speech.length / 16000 - 1.1) < 0.025);
  });
});
