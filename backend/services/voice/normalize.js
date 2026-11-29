// Cleans text so different ways of writing the same word look the same.
// "डॉक्टर!" and "डाक्टर" both become "डाक्टर"; "१०" becomes "10"; "10am" becomes "10 am".

// First code point (digit zero) of each Indian / Arabic digit block. Digits 0-9 follow in order.
const DIGIT_ZEROS = [0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x1c50, 0xabf0];
const NON_ASCII_DIGIT =
  /[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\u09e6-\u09ef\u0a66-\u0a6f\u0ae6-\u0aef\u0b66-\u0b6f\u0be6-\u0bef\u0c66-\u0c6f\u0ce6-\u0cef\u0d66-\u0d6f\u1c50-\u1c59\uabf0-\uabf9]/g;

export function toAsciiDigits(text) {
  return String(text).replace(NON_ASCII_DIGIT, (ch) => {
    const code = ch.codePointAt(0);
    const zero = DIGIT_ZEROS.find((start) => code >= start && code <= start + 9);
    return String(code - zero);
  });
}

// Hindi spelling variations that sound the same.
const DEVANAGARI_FIXES = [
  [/\u093c/g, ''], // nukta: ड़ -> ड, ज़ -> ज
  [/\u0901/g, '\u0902'], // chandrabindu -> anusvara: हाँ -> हां
  [/\u0949/g, '\u093e'], // ॉ -> ा : डॉक्टर -> डाक्टर
  [/\u0911/g, '\u0906'], // ऑ -> आ
  [/\u0945/g, '\u0947'], // ॅ -> े
  [/\u090d/g, '\u090f'], // ऍ -> ए
];

export function normalize(text) {
  if (text === undefined || text === null) return '';
  let value = toAsciiDigits(String(text).normalize('NFC').toLowerCase());
  for (const [pattern, replacement] of DEVANAGARI_FIXES) value = value.replace(pattern, replacement);
  value = value
    .replace(/[\u200b-\u200d\ufeff]/g, '') // invisible joiners used inside some Indian words
    .replace(/(\p{N})(?=\p{L})/gu, '$1 ') // "10am" -> "10 am"
    .replace(/(\p{L}\p{M}*)(?=\p{N})/gu, '$1 '); // "covid19" -> "covid 19"
  return value.replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
}

export const tokenize = (text) => {
  const clean = normalize(text);
  return clean ? clean.split(' ') : [];
};
