// Tips before a hospital visit: what to carry, when to reach, what to ask.
import { DISCLAIMER, EMERGENCY_NUMBERS, GUIDANCE_SECTIONS, SPECIALTY_TIPS, SPOKEN_SUMMARY } from '../data/guidance.js';
import { getSpecialty, specialtyName } from './specialtyService.js';
import { textLanguageFor } from './voice/languageService.js';

export function getGuidance({ specialty, lang = 'en' } = {}) {
  const textLang = textLanguageFor(lang);
  const pick = (text) => text?.[textLang] ?? text?.en ?? '';
  const found = specialty ? getSpecialty(specialty) : null;
  return {
    language: textLang,
    requestedLanguage: lang,
    specialty: found ? { id: found.id, name: specialtyName(found.id, textLang), icon: found.icon } : null,
    sections: GUIDANCE_SECTIONS.map((section) => ({
      id: section.id,
      icon: section.icon,
      title: pick(section.title),
      items: section.items.map(pick),
    })),
    specialtyTips: found ? (SPECIALTY_TIPS[found.id] ?? []).map(pick) : [],
    caution: found?.caution ? pick(found.caution) : null,
    emergencyNumbers: EMERGENCY_NUMBERS.map((entry) => ({ number: entry.number, label: pick(entry.label) })),
    disclaimer: pick(DISCLAIMER),
    spokenSummary: pick(SPOKEN_SUMMARY),
  };
}
