export const LANGUAGES = [
  { code: 'en', name: 'English', native: 'English', flag: '🇬🇧', rtl: false },
  { code: 'as', name: 'Assamese', native: 'অসমীয়া', flag: '🇮🇳', rtl: false },
  { code: 'bn', name: 'Bengali', native: 'বাংলা', flag: '🇮🇳', rtl: false },
  { code: 'brx', name: 'Bodo', native: 'बड़ो', flag: '🇮🇳', rtl: false },
  { code: 'doi', name: 'Dogri', native: 'डोगरी', flag: '🇮🇳', rtl: false },
  { code: 'gu', name: 'Gujarati', native: 'ગુજરાતી', flag: '🇮🇳', rtl: false },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी', flag: '🇮🇳', rtl: false },
  { code: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ', flag: '🇮🇳', rtl: false },
  { code: 'kas', name: 'Kashmiri', native: 'कॉशुर / كشميري', flag: '🇮🇳', rtl: true },
  { code: 'gom', name: 'Konkani', native: 'कोंकणी', flag: '🇮🇳', rtl: false },
  { code: 'mai', name: 'Maithili', native: 'मैथिली', flag: '🇮🇳', rtl: false },
  { code: 'ml', name: 'Malayalam', native: 'മലയാളം', flag: '🇮🇳', rtl: false },
  { code: 'mni', name: 'Manipuri', native: 'ꯃꯤꯇꯩꯂꯣꯟ', flag: '🇮🇳', rtl: false },
  { code: 'mr', name: 'Marathi', native: 'मराठी', flag: '🇮🇳', rtl: false },
  { code: 'ne', name: 'Nepali', native: 'नेपाली', flag: '🇮🇳', rtl: false },
  { code: 'or', name: 'Odia', native: 'ଓଡ଼ିଆ', flag: '🇮🇳', rtl: false },
  { code: 'pa', name: 'Punjabi', native: 'ਪੰਜਾਬੀ', flag: '🇮🇳', rtl: false },
  { code: 'sa', name: 'Sanskrit', native: 'संस्कृतम्', flag: '🇮🇳', rtl: false },
  { code: 'sat', name: 'Santali', native: 'ᱥᱤᱱᱛᱟᱲᱤ', flag: '🇮🇳', rtl: false },
  { code: 'sd', name: 'Sindhi', native: 'سنڌي', flag: '🇮🇳', rtl: true },
  { code: 'ta', name: 'Tamil', native: 'தமிழ்', flag: '🇮🇳', rtl: false },
  { code: 'te', name: 'Telugu', native: 'తెలుగు', flag: '🇮🇳', rtl: false },
  { code: 'ur', name: 'Urdu', native: 'اردو', flag: '🇮🇳', rtl: true },
];

// 22 scheduled Indian languages + English = 23 total.
// Scheduled-language coverage (all 22 scheduled languages present):
// as, bn, brx, doi, gu, hi, kn, kas, gom, mai, ml, mni, mr, ne, or, pa, sa, sat, sd, ta, te, ur + en.
// Note: 'bho' (Bhojpuri) was removed because it is not one of the 22 scheduled languages.

export const RTL_LANGUAGES = new Set(LANGUAGES.filter((l) => l.rtl).map((l) => l.code));

export const getLanguageName = (code) => {
  const lang = LANGUAGES.find((l) => l.code === code);
  return lang ? lang.native : 'English';
};

export const isRTL = (code) => RTL_LANGUAGES.has(code);

export const DEFAULT_LANGUAGE = 'en';

export const SCHEDULED_LANGUAGE_CODES = [
  'as', 'bn', 'brx', 'doi', 'gu', 'hi', 'kn', 'kas', 'gom', 'mai',
  'ml', 'mni', 'mr', 'ne', 'or', 'pa', 'sa', 'sat', 'sd', 'ta', 'te', 'ur',
];
