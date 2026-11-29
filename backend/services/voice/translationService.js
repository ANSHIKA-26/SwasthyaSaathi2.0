// Writes the app's reply in the person's own language with Gemini.
// The app's own replies exist in English and Hindi. For the other languages, Gemini translates the English
// reply. If Gemini is switched off (AI_ENABLED=false) or fails, the person gets the Hindi or English reply.
// (With an empty GEMINI_API_KEY the voice helper answers "API key not set" instead: see config.missingApiKeys.)
import { getAi } from './geminiService.js';
import { getLanguage } from './languageService.js';

const CACHE_SIZE = 500;
const cache = new Map();
const SCHEMA = { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] };

const systemFor = (language) =>
  [
    `Translate the message from a hospital-finder voice app into ${language.name} (${language.nativeName}), written in its usual script.`,
    'The listener is an elderly person in India: use simple, warm, everyday spoken words and keep it short.',
    'Keep every digit as a digit: phone numbers such as 108, 112 and 14567, PIN codes, reference codes such as DEMO-AB12CD, times and dates.',
    'Hospital, area and city names must stay recognisable: write them in the target script by sound.',
    'Do not add, drop or change any fact, and add no medical advice. Return JSON: {"text": "..."}.',
  ].join('\n');

function remember(key, value) {
  cache.delete(key);
  cache.set(key, value);
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value);
}

// Returns the text in `lang`, or null when it can't be translated (the caller then keeps its own text).
export async function translateText(text, lang) {
  const source = String(text ?? '').trim();
  const language = getLanguage(lang);
  const ai = getAi();
  if (!source || !language || lang === 'en' || !ai.enabled) return null;
  const key = `${lang}|${source}`;
  if (cache.has(key)) {
    const hit = cache.get(key);
    remember(key, hit);
    return hit;
  }
  try {
    const { value } = await ai.generateJson({ system: systemFor(language), prompt: source, schema: SCHEMA });
    const translated = typeof value?.text === 'string' ? value.text.trim() : '';
    if (!translated) return null;
    remember(key, translated);
    return translated;
  } catch {
    return null;
  }
}
