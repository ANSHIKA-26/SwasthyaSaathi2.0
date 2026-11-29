import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rootDir = path.resolve(backendDir, '..');

// node --test sets NODE_TEST_CONTEXT in each test process.
const isTest = process.env.NODE_ENV === 'test' || Boolean(process.env.NODE_TEST_CONTEXT);

// Read a ".env" file only if the user created one. Values already set in the
// environment always win, and backend/.env wins over the root .env.
if (!isTest) {
  for (const file of [path.join(backendDir, '.env'), path.join(rootDir, '.env')]) {
    if (!fs.existsSync(file)) continue;
    try {
      process.loadEnvFile(file);
    } catch (err) {
      console.warn(`[config] Could not read ${file}: ${err.message}`);
    }
  }
}

const read = (name, fallback = '') => {
  const value = process.env[name];
  return value === undefined || value.trim() === '' ? fallback : value.trim();
};

const readBool = (name, fallback) => {
  const value = read(name).toLowerCase();
  if (!value) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(value);
};

const readInt = (name, fallback) => {
  const value = Number.parseInt(read(name), 10);
  return Number.isFinite(value) ? value : fallback;
};

const readNumber = (name, fallback) => {
  const value = Number.parseFloat(read(name));
  return Number.isFinite(value) ? value : fallback;
};

// What the voice helper answers while a key it needs is empty, instead of quietly using a backup
// (the word rules, a Hindi or English reply, Gemini's voice or the browser's voice).
export const API_KEY_NOT_SET = 'API key not set';

export const config = Object.freeze({
  isTest,
  port: readInt('PORT', 5000),
  // Local database started by "npm run dev" (no username or password).
  mongodbUri: read('MONGODB_URI', 'mongodb://127.0.0.1:27017/swasthya_saathi'),
  usingCustomMongo: Boolean(read('MONGODB_URI')),
  // Used only when the MONGODB_URI link has no database name at the end.
  mongodbDbName: read('MONGODB_DB_NAME', 'swasthya_saathi'),
  corsOrigins: read('CORS_ORIGIN', 'http://localhost:3000,http://127.0.0.1:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  autoSeed: readBool('AUTO_SEED', true),
  doctorVisits: Object.freeze({
    encryptionKey: read('DOCTOR_VISIT_ENCRYPTION_KEY'),
    keyFile: path.resolve(backendDir, '.private', 'doctor-visits.key'),
    aiEnabled: readBool('DOCTOR_VISIT_AI_ENABLED', true),
  }),
  // Voice to text with a free Hugging Face Whisper model that runs on this computer (no key needed).
  speech: Object.freeze({
    enabled: !isTest && readBool('SPEECH_TO_TEXT_ENABLED', true),
    model: read('SPEECH_MODEL', 'onnx-community/whisper-large-v3-turbo'),
    cacheDir: path.resolve(backendDir, read('SPEECH_MODEL_DIR', '.models')),
  }),
  geocoding: Object.freeze({
    enabled: !isTest && readBool('GEOCODING_ENABLED', true),
    url: read('GEOCODING_URL', 'https://nominatim.openstreetmap.org/search'),
    userAgent: read('GEOCODING_USER_AGENT', 'SwasthyaSaathi/0.1 (hackathon demo)'),
    timeoutMs: readInt('GEOCODING_TIMEOUT_MS', 6000),
  }),
  // Real government hospitals from OpenStreetMap (free, no key needed). The sample hospitals
  // are only used when this is off, still loading, not reachable, or finds nothing.
  realHospitals: Object.freeze({
    enabled: !isTest && readBool('REAL_HOSPITALS_ENABLED', true),
    // Overpass servers, tried in this order. If one is slow or down, the next one is tried.
    overpassUrls: read(
      'OVERPASS_URLS',
      'https://maps.mail.ru/osm/tools/overpass/api/interpreter,https://overpass-api.de/api/interpreter,https://overpass.private.coffee/api/interpreter',
    )
      .split(',')
      .map((url) => url.trim())
      .filter(Boolean),
    userAgent: read('GEOCODING_USER_AGENT', 'SwasthyaSaathi/0.1 (hackathon demo)'),
  }),
  // Keys that are switched on (AI_ENABLED and SARVAM_ENABLED are on unless set to false) but empty.
  // While one is missing, every voice answer is API_KEY_NOT_SET. Tests use pretend services, so none is missing there.
  missingApiKeys: Object.freeze(
    [
      ['GEMINI_API_KEY', 'AI_ENABLED'],
      ['SARVAM_API_KEY', 'SARVAM_ENABLED'],
    ]
      .filter(([key, onSwitch]) => !isTest && readBool(onSwitch, true) && !read(key))
      .map(([key]) => key),
  ),
  // Google Gemini: understands any language, writes replies in the person's own language and reads them aloud.
  // Without GEMINI_API_KEY the voice helper answers "API key not set" (AI_ENABLED=false runs without Gemini on purpose).
  ai: Object.freeze({
    enabled: !isTest && readBool('AI_ENABLED', true) && Boolean(read('GEMINI_API_KEY')),
    apiKey: read('GEMINI_API_KEY'),
    url: read('GEMINI_API_URL', 'https://generativelanguage.googleapis.com/v1beta'),
    model: read('GEMINI_MODEL', 'gemini-flash-lite-latest'),
    // Tried when the first model is busy or not available.
    fallbackModel: read('GEMINI_FALLBACK_MODEL', 'gemini-3.1-flash-lite'),
    timeoutMs: readInt('GEMINI_TIMEOUT_MS', 8000),
    voice: Object.freeze({
      enabled: readBool('GEMINI_VOICE_ENABLED', true),
      model: read('GEMINI_TTS_MODEL', 'gemini-3.8-flash-lite-tts'),
      // A warm voice. Other voice names: https://aistudio.google.com/docs/speech-generation#voices
      voice: read('GEMINI_TTS_VOICE', 'Sulafat'),
      timeoutMs: readInt('GEMINI_TTS_TIMEOUT_MS', 30000),
    }),
  }),
  // Sarvam's Bulbul voice: natural voices for 11 Indian languages, used first for those.
  // Without SARVAM_API_KEY the voice helper answers "API key not set" (SARVAM_ENABLED=false runs without Bulbul on purpose).
  sarvam: Object.freeze({
    enabled: !isTest && readBool('SARVAM_ENABLED', true) && Boolean(read('SARVAM_API_KEY')),
    apiKey: read('SARVAM_API_KEY'),
    url: read('SARVAM_API_URL', 'https://api.sarvam.ai'),
    model: read('SARVAM_TTS_MODEL', 'bulbul:v4-flash'),
    // 1 = normal speed. A little slower is easier to follow for older people.
    pace: readNumber('SARVAM_TTS_PACE', 0.9),
    timeoutMs: readInt('SARVAM_TIMEOUT_MS', 10000),
  }),
});

export const redactUri = (uri) => uri.replace(/\/\/([^@/]+)@/, '//***@');
