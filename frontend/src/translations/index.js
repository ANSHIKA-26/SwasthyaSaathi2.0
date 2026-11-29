import en from './en.js';
import hi from './hi.js';

const MESSAGES = { en, hi };

// Shown on the home page as clearly-labelled demo commands (tapping one sends it like speech).
export const SAMPLE_PHRASES = {
  en: [
    'I have a heart problem, find a hospital',
    'Eye hospital in Delhi',
    'Hospitals near 560011',
    'Show my appointments',
    'What should I carry to the hospital?',
  ],
  hi: [
    'मुझे दिल की बीमारी है, अस्पताल ढूंढो',
    'दिल्ली में आंखों का अस्पताल',
    '560011 के पास अस्पताल',
    'मेरी अपॉइंटमेंट दिखाओ',
    'अस्पताल में क्या ले जाना है?',
  ],
};

// t('results.count', { count: 3 }) -> "3 hospitals found"
export function translator(lang) {
  const messages = MESSAGES[lang] ?? en;
  const lookup = (key) => messages[key] ?? en[key];
  const t = (key, params) => {
    const text = (params?.count === 1 && lookup(`${key}_one`)) || lookup(key) || key;
    if (!params) return text;
    return text.replace(/\{(\w+)\}/g, (match, name) => (params[name] ?? match));
  };
  t.has = (key) => lookup(key) !== undefined;
  return t;
}

// A friendly, translated message for an error from the API.
export function errorText(t, err) {
  const key = `error.${err?.code}`;
  if (t.has(key)) return t(key);
  return err?.message || t('error.SERVER_ERROR');
}
