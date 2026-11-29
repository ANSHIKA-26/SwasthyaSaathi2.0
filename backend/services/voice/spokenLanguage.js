// Which language did the person speak? Whisper gives a chance for each language; this picks one.
// In our trial Whisper was always very sure about real English (0.94 or more). Hindi was mostly
// clear too, but Hindi with English words in it ("इमरजेंसी है") sometimes looked like English
// (up to 0.74), and Whisper often mixed up the other Indian languages (it heard Bengali as
// Gujarati, and Gujarati as Hindi). So the app is careful:
// - It changes to English only when Whisper is very sure, and to Hindi when Hindi is the clear majority.
// - Another language counts only when Whisper is very sure.
// - A language the person picked (other than English, Hindi or Urdu) never changes by ear.
// - A very short answer ("हाँ", "ok") never changes the language: Whisper hears those as English.

// The usual languages that may change by ear.
const CAN_CHANGE = ['en', 'hi', 'ur'];
// Spoken Hindi and Urdu are the same, and Whisper sometimes hears plain Hindi as Sanskrit or Sindhi.
const HEARD_AS_HINDI = ['hi', 'ur', 'sa', 'sd'];
// Easily confused with Hindi, so a guess of one of these never replaces Hindi.
const SOUNDS_LIKE_HINDI = ['pa', 'mr', 'ne', 'gu'];
const HINDI_ENOUGH = 0.6;
const VERY_SURE = 0.9;

/**
 * chances: for example { hi: 0.82, ur: 0.1, en: 0.05, ... } (they add up to 1).
 * usual: the language the person has been using, or null if we don't know yet.
 * short: true for a very short answer.
 */
export function pickSpokenLanguage(chances, usual = null, { short = false } = {}) {
  if (usual && (short || !CAN_CHANGE.includes(usual))) return usual;
  // Hindi and Urdu sound the same, so keep the letters the person uses: Hindi, unless they use Urdu.
  const hindi = usual === 'ur' ? 'ur' : 'hi';
  const merged = {};
  for (const [code, chance] of Object.entries(chances)) {
    const into = HEARD_AS_HINDI.includes(code) ? hindi : code;
    merged[into] = (merged[into] ?? 0) + chance;
  }
  const codes = Object.keys(merged);
  if (!codes.length) return usual ?? 'en';
  const best = codes.reduce((top, code) => (merged[code] > merged[top] ? code : top));
  if (best === usual) return usual;
  if (best === hindi && merged[best] >= HINDI_ENOUGH) return best;
  if (usual === hindi && SOUNDS_LIKE_HINDI.includes(best)) return usual;
  if (merged[best] >= VERY_SURE) return best;
  return usual ?? 'en';
}
