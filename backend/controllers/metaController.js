import { isDbReady } from '../config/db.js';
import { BUILT_IN_LANGUAGES, LANGUAGES } from '../data/languages.js';
import { CATEGORY_NAMES } from '../data/sampleHospitals.js';
import { DataSource } from '../models/index.js';
import { getGuidance } from '../services/guidanceService.js';
import { listCities } from '../services/placeService.js';
import { DATA_SOURCES } from '../services/seedService.js';
import { listSpecialties } from '../services/specialtyService.js';
import { getAi } from '../services/voice/geminiService.js';
import { textLanguageFor } from '../services/voice/languageService.js';
import { speechStatus } from '../services/voice/speechToTextService.js';

export function health(_req, res) {
  res.json({
    status: 'ok',
    database: isDbReady() ? 'connected' : 'starting',
    // Voice to text model: off | loading | ready | error
    speech: speechStatus().state,
    time: new Date().toISOString(),
  });
}

export function languages(_req, res) {
  const ai = getAi();
  res.json({
    languages: LANGUAGES.map((language) => {
      const builtIn = BUILT_IN_LANGUAGES.includes(language.code);
      // Screen text for other languages is shown in Hindi or English.
      return {
        ...language,
        builtIn,
        fallback: builtIn ? null : textLanguageFor(language.code),
        // With the AI helper, spoken replies are written in the language itself.
        repliesInOwnLanguage: builtIn || ai.enabled,
      };
    }),
  });
}

export function departments(req, res) {
  res.json({ departments: listSpecialties(textLanguageFor(req.valid.query.lang)) });
}

export function cities(req, res) {
  res.json({ cities: listCities(textLanguageFor(req.valid.query.lang)) });
}

export function categories(req, res) {
  const lang = textLanguageFor(req.valid.query.lang);
  res.json({
    categories: Object.entries(CATEGORY_NAMES).map(([id, names]) => ({
      id,
      name: (names[lang] ?? names.en).replace(/^Sample /, '').replace(/^सैंपल /, ''),
    })),
  });
}

// Where the hospital information comes from (shown in the app, so people know what is sample data).
export async function sources(_req, res) {
  const list = isDbReady()
    ? await DataSource.find().sort({ status: 1, key: 1 }).select('-_id key name description url license attribution status').lean()
    : DATA_SOURCES;
  res.json({ sources: list });
}

export function guidance(req, res) {
  res.json(getGuidance(req.valid.query));
}
