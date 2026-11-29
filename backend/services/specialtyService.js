import { SPECIALTIES } from '../data/specialties.js';
import { compilePattern, createMatcher } from './voice/lexicon.js';

const BY_ID = new Map(SPECIALTIES.map((specialty) => [specialty.id, specialty]));

const keywordMatcher = createMatcher(
  Object.fromEntries(
    SPECIALTIES.map((s) => [s.id, [...s.keywords, s.id.replaceAll('_', ' '), s.names.en, s.names.hi]]),
  ),
);
const symptomMatcher = createMatcher(Object.fromEntries(SPECIALTIES.map((s) => [s.id, s.symptoms])));

// Every whole word used in department and symptom phrases, like "seene" from "seene + dard",
// so a body part is never taken for a place name. Word starts ("sun*") are left out on purpose:
// they would also block real places such as "Sundar Nagar".
const HEALTH_WORDS = new Set();
for (const specialty of SPECIALTIES) {
  for (const pattern of [...specialty.keywords, ...specialty.symptoms]) {
    for (const part of compilePattern(pattern).parts) {
      part.tokens.forEach((word, i) => {
        if (!(part.prefix && i === part.tokens.length - 1)) HEALTH_WORDS.add(word);
      });
    }
  }
}

export function isHealthWord(token) {
  if (HEALTH_WORDS.has(token)) return true;
  // English plurals: "shoulders" -> "shoulder", "knees" -> "knee".
  return /^[a-z]+s$/.test(token) && (HEALTH_WORDS.has(token.slice(0, -1)) || HEALTH_WORDS.has(token.slice(0, -2)));
}

export const isSpecialtyId = (id) => BY_ID.has(id);
export const getSpecialty = (id) => BY_ID.get(id) ?? null;

export function specialtyName(id, lang = 'en') {
  const specialty = BY_ID.get(id);
  if (!specialty) return id;
  return specialty.names[lang] ?? specialty.names.en;
}

export const listSpecialties = (lang = 'en') =>
  SPECIALTIES.map((s) => ({ id: s.id, icon: s.icon, name: specialtyName(s.id, lang), names: s.names }));

// Finds the department from what the person said.
// A department word ("heart") beats a symptom ("chest pain"); a longer match beats a shorter one.
export function matchSpecialty(tokens) {
  const scores = new Map();
  for (const hit of keywordMatcher.all(tokens)) {
    scores.set(hit.key, { id: hit.key, score: 100 + hit.length, keyword: true, symptom: false });
  }
  for (const hit of symptomMatcher.all(tokens)) {
    const current = scores.get(hit.key);
    const score = 50 + hit.length;
    if (current) current.symptom = true;
    else scores.set(hit.key, { id: hit.key, score, keyword: false, symptom: true });
  }
  const best = [...scores.values()].sort((a, b) => b.score - a.score)[0];
  if (!best) return null;
  return {
    id: best.id,
    fromSymptom: !best.keyword,
    showCaution: best.symptom && Boolean(BY_ID.get(best.id).caution),
  };
}
