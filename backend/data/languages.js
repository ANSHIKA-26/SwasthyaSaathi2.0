// The 22 scheduled languages of India + English.
// code  = short language code used across the app.
// bcp47 = language code used by the browser's own speech features.
export const LANGUAGES = [
  { code: 'en', name: 'English', nativeName: 'English', bcp47: 'en-IN', script: 'Latn' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', bcp47: 'hi-IN', script: 'Deva' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', bcp47: 'bn-IN', script: 'Beng' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', bcp47: 'te-IN', script: 'Telu' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', bcp47: 'mr-IN', script: 'Deva' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', bcp47: 'ta-IN', script: 'Taml' },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', bcp47: 'ur-IN', script: 'Arab', rtl: true },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', bcp47: 'gu-IN', script: 'Gujr' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', bcp47: 'kn-IN', script: 'Knda' },
  { code: 'or', name: 'Odia', nativeName: 'ଓଡ଼ିଆ', bcp47: 'or-IN', script: 'Orya' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', bcp47: 'ml-IN', script: 'Mlym' },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', bcp47: 'pa-IN', script: 'Guru' },
  { code: 'as', name: 'Assamese', nativeName: 'অসমীয়া', bcp47: 'as-IN', script: 'Beng' },
  { code: 'mai', name: 'Maithili', nativeName: 'मैथिली', bcp47: 'mai-IN', script: 'Deva' },
  { code: 'sat', name: 'Santali', nativeName: 'ᱥᱟᱱᱛᱟᱲᱤ', bcp47: 'sat-IN', script: 'Olck' },
  { code: 'ks', name: 'Kashmiri', nativeName: 'کٲشُر', bcp47: 'ks-IN', script: 'Arab', rtl: true },
  { code: 'ne', name: 'Nepali', nativeName: 'नेपाली', bcp47: 'ne-IN', script: 'Deva' },
  { code: 'sd', name: 'Sindhi', nativeName: 'سنڌي', bcp47: 'sd-IN', script: 'Arab', rtl: true },
  { code: 'gom', name: 'Konkani', nativeName: 'कोंकणी', bcp47: 'kok-IN', script: 'Deva' },
  { code: 'doi', name: 'Dogri', nativeName: 'डोगरी', bcp47: 'doi-IN', script: 'Deva' },
  { code: 'mni', name: 'Manipuri', nativeName: 'মৈতৈলোন্', bcp47: 'mni-IN', script: 'Beng' },
  { code: 'brx', name: 'Bodo', nativeName: 'बड़ो', bcp47: 'brx-IN', script: 'Deva' },
  { code: 'sa', name: 'Sanskrit', nativeName: 'संस्कृतम्', bcp47: 'sa-IN', script: 'Deva' },
];

export const LANGUAGE_CODES = LANGUAGES.map((language) => language.code);

// Replies and screen text are fully written in the app for these languages.
// Other languages are shown Hindi text (if written in the same letters) or English text.
export const BUILT_IN_LANGUAGES = ['en', 'hi'];
