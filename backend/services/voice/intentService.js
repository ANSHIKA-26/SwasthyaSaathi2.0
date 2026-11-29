// Decides WHAT the person wants (the "intent") from one sentence plus the current screen.
// Rules are checked from most important (emergency) to least important.
import { detectLanguage } from './languageService.js';
import { FILLER, extractEntities } from './entities.js';
import { VOCAB } from './lexicon.js';

export const INTENTS = [
  'EMERGENCY', 'STOP', 'REPEAT', 'CONFIRM', 'CANCEL', 'CHANGE_LANGUAGE', 'OPEN_LANGUAGE', 'GO_HOME', 'GO_BACK',
  'SHOW_APPOINTMENTS', 'CANCEL_APPOINTMENT', 'VISIT_GUIDANCE', 'BOOK_APPOINTMENT', 'OPD_TIMINGS', 'HELP', 'FILL_FIELD',
  'SELECT_OPTION', 'NEXT', 'SELECT_RESULT', 'PROVIDE_LOCATION', 'SEARCH_HOSPITAL', 'UNKNOWN',
];

const BOOKING_FIELDS = ['date', 'time', 'name', 'age', 'phone'];

export function understand(text, { screen = {}, state = {}, today } = {}) {
  const { entities, tokens } = extractEntities(text, { step: screen.step, today });
  const detectedLanguage = detectLanguage(text);
  const result = (intent, confidence = 0.85) => ({
    intent,
    confidence,
    entities,
    detectedLanguage,
    normalized: tokens.join(' '),
  });
  if (!tokens.length) return result('UNKNOWN', 0);

  const has = (list) => VOCAB[list].test(tokens);
  const searchWords = has('search');
  const domain = Boolean(
    entities.specialty || entities.place || searchWords || has('appointment') || has('book') || has('opd') || has('guidance'),
  );
  const meaningful = tokens.filter((t) => !FILLER.has(t)).length;
  const awaiting = screen.awaiting || state.pending?.type;
  const resultsCount = screen.resultIds?.length || state.lastResults?.length || 0;
  const optionsCount = screen.options?.length || 0;
  const onBooking = screen.name === 'booking';

  if (has('emergency')) return result('EMERGENCY', 0.95);
  if (has('stop') && tokens.length <= 3) return result('STOP', 0.9);
  if (has('repeat') && tokens.length <= 4 && !domain) return result('REPEAT', 0.9);
  if (awaiting === 'confirm' || awaiting === 'location_consent') {
    if (has('no')) return result('CANCEL', 0.9);
    if (has('yes')) return result('CONFIRM', 0.9);
  }
  // We asked "Shall I cancel this appointment?". A "no" always wins, so nothing is cancelled by mistake.
  // Naming another one ("the second one") picks that one instead, and we ask again.
  const picked = entities.ordinal !== undefined || entities.date !== undefined;
  if (awaiting === 'cancel_confirm') {
    if (picked) return result('CANCEL_APPOINTMENT', 0.9);
    if (has('refuse')) return result('CANCEL', 0.9);
    if (has('yes') || has('cancelWord')) return result('CONFIRM', 0.9);
    if (has('no')) return result('CANCEL', 0.9);
  }
  // We read out the appointments and asked which one to cancel.
  if (awaiting === 'cancel_choice') {
    if (picked) return result('CANCEL_APPOINTMENT', 0.9);
    if (has('refuse') || (has('no') && !has('cancelWord'))) return result('CANCEL', 0.9);
  }
  if (entities.language && (has('languageCue') || meaningful <= 2)) {
    if (!domain) return result('CHANGE_LANGUAGE', 0.9);
    entities.switchLanguage = entities.language;
  }
  if (!entities.language && has('languageWord') && !domain) return result('OPEN_LANGUAGE', 0.8);
  if (!domain) {
    // "होम पेज पर चलो" and "go to home page" are four words.
    if (has('home') && tokens.length <= 4) return result('GO_HOME');
    if (has('back') && tokens.length <= 3) return result('GO_BACK');
  }
  // "Cancel my appointment" (on the booking screen, "cancel" still means "stop this booking").
  if (has('cancelWord') && (has('appointment') || screen.name === 'appointments') && !onBooking) {
    return result('CANCEL_APPOINTMENT');
  }
  if (has('appointment') && has('mine') && !has('book')) return result('SHOW_APPOINTMENTS');
  if (has('guidance')) return result('VISIT_GUIDANCE');
  if (has('appointment') || has('book')) return result('BOOK_APPOINTMENT');
  if (has('opd')) return result('OPD_TIMINGS');
  if (has('help') && !domain) return result('HELP');

  if (onBooking) {
    const fields = BOOKING_FIELDS.filter((field) => entities[field] !== undefined);
    if (fields.length) {
      entities.fields = fields;
      return result('FILL_FIELD');
    }
    if (entities.ordinal !== undefined && optionsCount) return result('SELECT_OPTION');
    if (has('next')) return result('NEXT');
  } else if (entities.ordinal !== undefined && resultsCount && !['details', 'time'].includes(screen.step)) {
    return result('SELECT_RESULT');
  }

  const locationOnly = (entities.place || entities.placeQuery || entities.nearMe) && !entities.specialty && !searchWords;
  if (awaiting === 'location' && locationOnly) return result('PROVIDE_LOCATION');
  if (searchWords || entities.specialty || entities.place || entities.nearMe || entities.hospitalType) {
    return result('SEARCH_HOSPITAL');
  }
  return result('UNKNOWN', 0.2);
}
