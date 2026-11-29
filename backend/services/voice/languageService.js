// Which language is the person using, and which language should the reply be in?
import { BUILT_IN_LANGUAGES, LANGUAGES } from '../../data/languages.js';
import { renderParts } from './messages.js';

const BY_CODE = new Map(LANGUAGES.map((language) => [language.code, language]));

const SCRIPTS = [
  ['hi', /[\u0900-\u097f]/gu],
  ['bn', /[\u0980-\u09ff]/gu],
  ['pa', /[\u0a00-\u0a7f]/gu],
  ['gu', /[\u0a80-\u0aff]/gu],
  ['or', /[\u0b00-\u0b7f]/gu],
  ['ta', /[\u0b80-\u0bff]/gu],
  ['te', /[\u0c00-\u0c7f]/gu],
  ['kn', /[\u0c80-\u0cff]/gu],
  ['ml', /[\u0d00-\u0d7f]/gu],
  ['ur', /[\u0600-\u06ff]/gu],
  ['sat', /[\u1c50-\u1c7f]/gu],
  ['mni', /[\uabc0-\uabff]/gu],
];

// Languages that share a script: a Marathi speaker writes in the same letters as Hindi.
const SAME_SCRIPT = {
  hi: ['hi', 'mr', 'mai', 'ne', 'sa', 'gom', 'doi', 'brx'],
  bn: ['bn', 'as', 'mni'],
  ur: ['ur', 'ks', 'sd'],
};
const MARATHI_HINTS = /(आहे|आहेत|माझ|नाही|पाहिजे|कुठे|दाखवा|रुग्णालय)/u;

export const getLanguage = (code) => BY_CODE.get(code) ?? null;
export const isSupportedLanguage = (code) => BY_CODE.has(code);

// Language from the letters used. Returns null for English letters (could be English or Hinglish).
export function detectLanguage(text) {
  const value = String(text ?? '');
  let best = null;
  let bestCount = 0;
  for (const [code, pattern] of SCRIPTS) {
    const count = value.match(pattern)?.length ?? 0;
    if (count > bestCount) {
      best = code;
      bestCount = count;
    }
  }
  if (best === 'hi' && MARATHI_HINTS.test(value)) return 'mr';
  return best;
}

export function chooseReplyLanguage(chosen, detected) {
  const base = isSupportedLanguage(chosen) ? chosen : 'en';
  if (!detected || detected === base) return base;
  if (SAME_SCRIPT[detected]?.includes(base)) return base;
  return detected;
}

// Text is written in the app in English and Hindi. Languages written in the same letters as Hindi
// (Devanagari) are shown Hindi text; all others are shown English text.
const fallbackFor = (lang) => (SAME_SCRIPT.hi.includes(lang) ? 'hi' : 'en');

// Which built-in language (en or hi) to use for fixed text such as visit tips.
export const textLanguageFor = (lang) => (BUILT_IN_LANGUAGES.includes(lang) ? lang : fallbackFor(lang));

export function localizeParts(parts, lang) {
  const textLang = textLanguageFor(lang);
  return { text: renderParts(parts, textLang), lang: textLang };
}
