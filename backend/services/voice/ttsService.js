// Reads a reply aloud on the server. The voices are tried in this order:
//   1. Sarvam's Bulbul: natural Indian voices for 11 languages (hi, en, bn, gu, kn, ml, mr, or, pa, ta, te).
//   2. Gemini: Assamese, Maithili, Nepali, Kashmiri, Manipuri, Santali and Urdu (and a best try for the
//      rest), and the backup when Bulbul is down or out of credit.
// When no server voice works, the website uses the browser's own voice (or shows the text).
// An empty key is different: the answer is then "API key not set" (see voiceController.respond).
import { LANGUAGE_CODES } from '../../data/languages.js';
import { getAi } from './geminiService.js';
import { getSarvam } from './sarvamService.js';

const CACHE_SIZE = 30;
// How Gemini's voice should sound. ("Slow" is left out on purpose: it makes every clip much longer.)
const STYLE = 'warm, calm and clear';
const cache = new Map();
const running = new Map();

const PROVIDERS = [
  {
    name: 'bulbul',
    speaks: (lang) => Boolean(getSarvam().speaks?.(lang)),
    speak: (text, lang) => getSarvam().speak({ text, lang }),
  },
  {
    name: 'gemini',
    speaks: () => Boolean(getAi().voiceEnabled),
    speak: (text) => getAi().speak({ text, style: STYLE }),
  },
];

// The first server voice for a language, or null when only the browser's voice is left.
export const serverVoiceFor = (lang) => PROVIDERS.find((provider) => provider.speaks(lang))?.name ?? null;

// { hi: 'bulbul', as: 'gemini', ... } for every language that has a server voice.
export function serverVoices() {
  const voices = {};
  for (const lang of LANGUAGE_CODES) {
    const name = serverVoiceFor(lang);
    if (name) voices[lang] = name;
  }
  return voices;
}

// The voices in use, best first: for example ['bulbul', 'gemini'].
export const serverVoiceNames = () => {
  const used = new Set(Object.values(serverVoices()));
  return PROVIDERS.map((provider) => provider.name).filter((name) => used.has(name));
};

export const serverVoiceAvailable = () => serverVoiceNames().length > 0;

function remember(key, clip) {
  cache.delete(key);
  cache.set(key, clip);
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value);
}

async function speakWithProviders(text, lang) {
  for (const provider of PROVIDERS) {
    if (!provider.speaks(lang)) continue;
    try {
      const { audio, mimeType } = await provider.speak(text, lang);
      if (audio) return { audio, mimeType, provider: provider.name };
    } catch {
      // Each voice service logs its own problems. Try the next one.
    }
  }
  return null;
}

// Returns { audio (base64), mimeType, provider }, or null when the browser's voice should be used.
export async function textToSpeech(text, lang) {
  const clean = String(text ?? '').trim();
  if (!clean || !serverVoiceFor(lang)) return null;
  const key = `${lang}|${clean}`;
  if (cache.has(key)) {
    const hit = cache.get(key);
    remember(key, hit);
    return hit;
  }
  // The same reply asked for twice at once (for example a double tap) is made only once.
  if (running.has(key)) return running.get(key);
  const job = speakWithProviders(clean, lang)
    .then((clip) => {
      if (clip) remember(key, clip);
      return clip;
    })
    .finally(() => running.delete(key));
  running.set(key, job);
  return job;
}
