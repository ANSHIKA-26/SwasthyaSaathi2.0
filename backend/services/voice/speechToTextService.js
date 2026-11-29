// Voice to text with Whisper large-v3 turbo: a free Hugging Face model that runs on this computer.
// No key or account is needed. The first start downloads it once (about 1.1 GB) into backend/.models.
// It runs in its own thread (speechWorker.js), so hospital searches stay fast while someone is speaking.
import { Worker } from 'node:worker_threads';
import { config } from '../../config/env.js';
import { badRequest, unavailable } from '../../utils/errors.js';
import { decodeWav, findSpeechAndLength, SAMPLE_RATE } from '../../utils/wav.js';

// Our languages that Whisper knows. It does not know Odia, Maithili, Kashmiri, Konkani, Dogri,
// Manipuri, Bodo or Santali; for those the website uses the browser's own listener (or typing).
export const WHISPER_LANGUAGES = ['en', 'hi', 'bn', 'te', 'mr', 'ta', 'ur', 'gu', 'kn', 'ml', 'pa', 'as', 'ne', 'sd', 'sa'];

// Sound shorter than this ("हाँ", "ok") is too short to tell the language by ear.
const SHORT_SECONDS = 0.8;
const MAX_WAITING = 4;
const TIMEOUT_MS = 60_000;
// If the model cannot start (for example no internet the first time), try again after these waits.
const RETRY_AFTER_MS = [30_000, 2 * 60_000, 10 * 60_000];

const speech = { state: 'off', progress: null, loggedStep: -10, worker: null, jobs: new Map(), nextId: 1, failures: 0 };

// "onnx-community/whisper-large-v3-turbo" -> "Whisper large v3 turbo"
function modelName(model) {
  const name = model.split('/').pop().replace(/[-_]+/g, ' ');
  return name.charAt(0).toUpperCase() + name.slice(1);
}

// state: off (not started or turned off) | loading | ready | error
export function speechStatus() {
  return {
    name: modelName(config.speech.model),
    model: config.speech.model,
    state: speech.state,
    progress: speech.progress,
    languages: WHISPER_LANGUAGES,
  };
}

function fail(reason) {
  const worker = speech.worker;
  speech.worker = null;
  worker?.terminate().catch(() => {});
  for (const job of speech.jobs.values()) {
    job.reject(unavailable('Voice to text stopped working. Please try again, or type.', 'SPEECH_FAILED'));
  }
  speech.jobs.clear();
  speech.state = 'error';
  speech.progress = null;
  const wait = RETRY_AFTER_MS[speech.failures];
  speech.failures += 1;
  console.warn(
    `[speech] The voice model is not working: ${reason}. ` +
      (wait ? `Trying again in ${wait / 1000} seconds.` : 'Typing and the browser microphone still work.'),
  );
  if (wait) setTimeout(startSpeechModel, wait).unref();
}

function onMessage(message) {
  if (message.type === 'progress') {
    // Never go backwards, even if a new file starts downloading.
    speech.progress = Math.max(speech.progress ?? 0, message.percent);
    const step = Math.floor(speech.progress / 10) * 10;
    if (step > speech.loggedStep) {
      speech.loggedStep = step;
      console.log(`[speech] Downloading the voice model (only the first time): ${step}%`);
    }
  } else if (message.type === 'ready') {
    speech.state = 'ready';
    speech.progress = null;
    speech.failures = 0;
    console.log(`[speech] Voice model is ready (took ${message.seconds} s).`);
  } else if (message.type === 'failed') {
    fail(message.error);
  } else if (message.type === 'result') {
    const job = speech.jobs.get(message.id);
    if (!job) return;
    speech.jobs.delete(message.id);
    if (!message.error) {
      job.resolve({ text: message.text, language: message.language, truncated: message.truncated });
      return;
    }
    console.warn(`[speech] Could not turn a recording into text: ${message.error}`);
    job.reject(unavailable('Voice to text did not work this time. Please try again, or type.', 'SPEECH_FAILED'));
  }
}

// Called once when the server starts (never in tests, so they don't download the model).
export function startSpeechModel() {
  if (!config.speech.enabled || speech.worker) return;
  speech.state = 'loading';
  speech.progress = null;
  speech.loggedStep = -10;
  console.log(`[speech] Getting the voice model ready: ${config.speech.model}`);
  const worker = new Worker(new URL('./speechWorker.js', import.meta.url), {
    workerData: { model: config.speech.model, cacheDir: config.speech.cacheDir, languages: WHISPER_LANGUAGES },
  });
  worker.unref();
  speech.worker = worker;
  worker.on('message', (message) => {
    if (speech.worker === worker) onMessage(message);
  });
  worker.on('error', (err) => {
    if (speech.worker === worker) fail(err.message);
  });
  worker.on('exit', (code) => {
    if (speech.worker === worker) fail(`the voice thread stopped (code ${code})`);
  });
}

// Gives { text, language }: the words, and the language Whisper heard.
function run(samples, usual, short, maxTokens) {
  return new Promise((resolve, reject) => {
    const id = speech.nextId;
    speech.nextId += 1;
    const timer = setTimeout(() => {
      speech.jobs.delete(id);
      reject(unavailable('Understanding the voice took too long. Please try again, or type.', 'SPEECH_TIMEOUT'));
    }, TIMEOUT_MS);
    const finish = (done) => (value) => {
      clearTimeout(timer);
      done(value);
    };
    speech.jobs.set(id, { resolve: finish(resolve), reject: finish(reject) });
    const copy = Float32Array.from(samples);
    speech.worker.postMessage({ id, samples: copy, usual, short, maxTokens }, [copy.buffer]);
  });
}

// Whisper sometimes gives back only dots or symbols for noise.
function cleanText(text) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  return /[\p{L}\p{N}]/u.test(clean) ? clean : '';
}

// audio = a base64 WAV recording. The recording is only used here and never saved.
// language = the language the person has been using, or null if we don't know yet. It is only a
// hint: Whisper works out which language was spoken, and the answer says which ({ text, language }).
export async function transcribe({ audio, language = null, maxTokens = 200 }) {
  if (language && !WHISPER_LANGUAGES.includes(language)) {
    throw badRequest(
      'Voice to text on the server does not know this language yet. Please type, or use the browser microphone.',
      'LANGUAGE_NOT_SUPPORTED',
    );
  }
  if (speech.state === 'loading') {
    throw unavailable('The voice model is still getting ready. Please try again in a minute, or type.', 'SPEECH_MODEL_LOADING');
  }
  if (speech.state !== 'ready') {
    throw unavailable('Voice to text is not available right now. Please type instead.', 'SPEECH_NOT_AVAILABLE');
  }

  const found = findSpeechAndLength(decodeWav(Buffer.from(audio, 'base64')));
  if (!found) return { text: '', language };
  if (speech.jobs.size >= MAX_WAITING) {
    throw unavailable('Many people are speaking right now. Please try again in a moment.', 'SPEECH_BUSY');
  }

  const startedAt = Date.now();
  const heard = await run(found.samples, language, found.seconds < SHORT_SECONDS, Math.min(400, Math.max(200, maxTokens)));
  const text = cleanText(heard.text);
  // Only how long it took and the language codes, never what was said (it can be about someone's health).
  console.log(
    `[speech] ${(found.samples.length / SAMPLE_RATE).toFixed(1)} s of speech (heard ${heard.language}, usual ${language ?? 'none'}) turned into text in ${((Date.now() - startedAt) / 1000).toFixed(1)} s.`,
  );
  return { text, language: heard.language, truncated: Boolean(heard.truncated) };
}
