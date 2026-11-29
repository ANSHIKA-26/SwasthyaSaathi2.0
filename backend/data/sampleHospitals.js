// Made-up hospitals for the demo. They are NOT real hospitals.
// The areas, PIN codes and map points are real, so search and maps behave like the real thing.
const FULL = [
  'general_medicine', 'cardiology', 'diabetology', 'orthopaedics', 'ophthalmology', 'dermatology',
  'neurology', 'ent', 'geriatrics', 'dental', 'pulmonology', 'nephrology',
];
const LARGE = [
  'general_medicine', 'cardiology', 'diabetology', 'orthopaedics', 'ophthalmology', 'ent', 'geriatrics',
  'dental', 'pulmonology',
];
const BASIC = ['general_medicine', 'diabetology', 'geriatrics', 'dental', 'ophthalmology'];

export const CATEGORY_NAMES = {
  medical_college: { en: 'Sample Govt. Medical College Hospital', hi: 'सैंपल सरकारी मेडिकल कॉलेज अस्पताल' },
  district: { en: 'Sample District Hospital', hi: 'सैंपल ज़िला अस्पताल' },
  general: { en: 'Sample Govt. General Hospital', hi: 'सैंपल सरकारी जनरल अस्पताल' },
  chc: { en: 'Sample Community Health Centre', hi: 'सैंपल सामुदायिक स्वास्थ्य केंद्र' },
  uphc: { en: 'Sample Urban Health Centre', hi: 'सैंपल शहरी स्वास्थ्य केंद्र' },
};

// offset = small move (in degrees) from the area centre, so pins don't sit on top of each other.
export const SAMPLE_HOSPITALS = [
  { locality: 'jayanagar', category: 'general', specialties: LARGE, offset: [0.0021, -0.0018] },
  { locality: 'shivajinagar', category: 'medical_college', specialties: FULL, offset: [-0.0015, 0.0012] },
  { locality: 'koramangala', category: 'uphc', specialties: BASIC, offset: [0.0011, 0.0016] },
  { locality: 'malleshwaram', category: 'district', specialties: LARGE, offset: [-0.0019, -0.0011] },
  { locality: 'karol_bagh', category: 'medical_college', specialties: FULL, offset: [0.0014, 0.0017] },
  { locality: 'lajpat_nagar', category: 'general', specialties: LARGE, offset: [-0.0012, 0.0019] },
  { locality: 'dwarka', category: 'district', specialties: LARGE, offset: [0.0018, -0.0014] },
  { locality: 'rohini', category: 'chc', specialties: BASIC, offset: [-0.0016, -0.0013] },
  { locality: 'dadar', category: 'medical_college', specialties: FULL, offset: [0.0013, 0.0011] },
  { locality: 'andheri', category: 'general', specialties: LARGE, offset: [-0.0017, 0.0014] },
  { locality: 'borivali', category: 'uphc', specialties: BASIC, offset: [0.0012, -0.0016] },
  { locality: 't_nagar', category: 'general', specialties: LARGE, offset: [0.0016, 0.0013] },
  { locality: 'mylapore', category: 'uphc', specialties: BASIC, offset: [-0.0011, -0.0015] },
  { locality: 'tambaram', category: 'medical_college', specialties: FULL, offset: [0.0019, 0.0012] },
  { locality: 'salt_lake', category: 'district', specialties: LARGE, offset: [-0.0014, 0.0016] },
  { locality: 'park_circus', category: 'medical_college', specialties: FULL, offset: [0.0012, -0.0012] },
  { locality: 'koti', category: 'medical_college', specialties: FULL, offset: [-0.0013, 0.0015] },
  { locality: 'kukatpally', category: 'chc', specialties: BASIC, offset: [0.0015, -0.0017] },
  { locality: 'aminabad', category: 'district', specialties: LARGE, offset: [0.0011, 0.0013] },
  { locality: 'gomti_nagar', category: 'medical_college', specialties: FULL, offset: [-0.0018, -0.0012] },
  { locality: 'c_scheme', category: 'medical_college', specialties: FULL, offset: [0.0017, 0.0011] },
  { locality: 'malviya_nagar', category: 'uphc', specialties: BASIC, offset: [-0.0012, 0.0014] },
];

export const FACILITIES_BY_CATEGORY = {
  medical_college: ['senior_counter', 'wheelchair', 'ramp', 'lift', 'pharmacy', 'lab', 'xray', 'drinking_water', 'toilets', 'ambulance'],
  district: ['senior_counter', 'wheelchair', 'ramp', 'pharmacy', 'lab', 'xray', 'drinking_water', 'toilets', 'ambulance'],
  general: ['senior_counter', 'wheelchair', 'ramp', 'pharmacy', 'lab', 'drinking_water', 'toilets'],
  chc: ['wheelchair', 'ramp', 'pharmacy', 'lab', 'drinking_water'],
  uphc: ['wheelchair', 'pharmacy', 'drinking_water'],
};

export const COMMON_NOTICES = [
  {
    en: 'Senior citizens (60+) can use the separate registration counter.',
    hi: 'वरिष्ठ नागरिक (60+) अलग पंजीकरण काउंटर का उपयोग कर सकते हैं।',
  },
  {
    en: 'Please bring your Aadhaar card or any photo ID for registration.',
    hi: 'पंजीकरण के लिए आधार कार्ड या कोई भी फोटो पहचान पत्र साथ लाएं।',
  },
];

// When each department's OPD runs (0 = Sunday ... 6 = Saturday). Times are Indian Standard Time.
export const OPD_PATTERNS = {
  general_medicine: { days: [1, 2, 3, 4, 5, 6], opensAt: '09:00', closesAt: '13:00' },
  cardiology: { days: [2, 4], opensAt: '09:00', closesAt: '13:00' },
  diabetology: { days: [1, 3, 5], opensAt: '09:30', closesAt: '13:00' },
  orthopaedics: { days: [1, 3, 5], opensAt: '09:00', closesAt: '13:00' },
  ophthalmology: { days: [2, 4, 6], opensAt: '09:00', closesAt: '13:00' },
  dermatology: { days: [1, 4], opensAt: '10:00', closesAt: '13:00' },
  neurology: { days: [3, 6], opensAt: '10:00', closesAt: '13:00' },
  ent: { days: [2, 5], opensAt: '09:00', closesAt: '13:00' },
  geriatrics: { days: [1, 2, 3, 4, 5, 6], opensAt: '09:00', closesAt: '12:00' },
  dental: { days: [1, 2, 3, 4, 5, 6], opensAt: '09:00', closesAt: '14:00' },
  pulmonology: { days: [1, 4], opensAt: '09:00', closesAt: '13:00' },
  nephrology: { days: [3, 5], opensAt: '10:00', closesAt: '13:00' },
};
