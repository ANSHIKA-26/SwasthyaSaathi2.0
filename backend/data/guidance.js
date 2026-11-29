// Simple tips for a hospital visit. General information only, not medical advice.
export const GUIDANCE_SECTIONS = [
  {
    id: 'documents',
    icon: '📄',
    title: { en: 'Things to carry', hi: 'साथ में क्या ले जाएं' },
    items: [
      { en: 'A photo ID, like your Aadhaar card, in case the hospital asks for it.', hi: 'कोई फोटो पहचान पत्र, जैसे आधार कार्ड, अगर अस्पताल मांगे तो दिखाने के लिए।' },
      { en: 'Old prescriptions and test reports, in one folder.', hi: 'पुराने पर्चे और जांच की रिपोर्ट, एक फ़ोल्डर में।' },
      { en: 'A list of the medicines you take now.', hi: 'अभी जो दवाइयां लेते हैं, उनकी सूची।' },
      { en: 'Ayushman Bharat (PM-JAY) card, if you have one.', hi: 'आयुष्मान भारत (PM-JAY) कार्ड, अगर आपके पास है।' },
      { en: 'Your spectacles, hearing aid, and a little cash.', hi: 'अपना चश्मा, सुनने की मशीन और थोड़े पैसे।' },
    ],
  },
  {
    id: 'before',
    icon: '⏰',
    title: { en: 'Before you leave home', hi: 'घर से निकलने से पहले' },
    items: [
      { en: 'Reach the hospital 30 to 60 minutes early.', hi: 'अस्पताल 30 से 60 मिनट पहले पहुंचें।' },
      { en: 'Registration usually closes one hour before the OPD ends.', hi: 'पंजीकरण आमतौर पर ओपीडी खत्म होने से एक घंटा पहले बंद हो जाता है।' },
      { en: 'Take your usual medicines, unless your doctor told you not to.', hi: 'अपनी रोज़ की दवाइयां लें, जब तक डॉक्टर ने मना न किया हो।' },
      { en: 'If possible, take a family member or friend with you.', hi: 'हो सके तो परिवार के किसी सदस्य या दोस्त को साथ ले जाएं।' },
      { en: 'Carry water and a small snack.', hi: 'पानी और थोड़ा नाश्ता साथ रखें।' },
    ],
  },
  {
    id: 'at_hospital',
    icon: '🏥',
    title: { en: 'At the hospital', hi: 'अस्पताल में' },
    items: [
      { en: 'Go to the registration counter first and get your OPD slip.', hi: 'पहले पंजीकरण काउंटर पर जाएं और ओपीडी पर्ची लें।' },
      {
        en: 'Some counters have an ABHA QR code. If you use the ABHA app, you can scan it to share your details and get a token faster. This is optional.',
        hi: 'कुछ काउंटर पर आभा (ABHA) का QR कोड होता है। अगर आप आभा ऐप इस्तेमाल करते हैं, तो इसे स्कैन करके अपनी जानकारी भेज सकते हैं और जल्दी टोकन पा सकते हैं। यह ज़रूरी नहीं है।',
      },
      { en: 'Ask for the senior citizen counter or queue.', hi: 'वरिष्ठ नागरिक काउंटर या लाइन के बारे में पूछें।' },
      { en: 'Show the slip at the department and wait for your turn.', hi: 'विभाग में पर्ची दिखाएं और अपनी बारी का इंतज़ार करें।' },
      { en: 'Ask the help desk for a wheelchair if you need one.', hi: 'ज़रूरत हो तो हेल्प डेस्क से व्हीलचेयर मांगें।' },
    ],
  },
  {
    id: 'after',
    icon: '💊',
    title: { en: 'After seeing the doctor', hi: 'डॉक्टर से मिलने के बाद' },
    items: [
      { en: 'Ask the doctor to explain your medicines in simple words.', hi: 'डॉक्टर से दवाइयों के बारे में आसान शब्दों में पूछें।' },
      { en: 'Ask at the hospital pharmacy which medicines are free.', hi: 'अस्पताल की फार्मेसी में पूछें कि कौन सी दवाइयां मुफ़्त हैं।' },
      { en: 'Write down the date of your next visit.', hi: 'अगली बार आने की तारीख लिख लें।' },
    ],
  },
];

export const SPECIALTY_TIPS = {
  general_medicine: [
    { en: 'Write down your problems and since when you have them.', hi: 'अपनी तकलीफें और वे कब से हैं, लिखकर ले जाएं।' },
  ],
  cardiology: [
    { en: 'Bring your old ECG and heart reports.', hi: 'पुरानी ईसीजी और दिल की रिपोर्ट साथ लाएं।' },
    { en: 'Tell the doctor about chest pain, breathlessness or swelling in the feet.', hi: 'सीने में दर्द, सांस फूलना या पैरों में सूजन के बारे में डॉक्टर को बताएं।' },
  ],
  diabetology: [
    { en: 'If a fasting blood test is needed, do not eat after dinner the night before. Carry a snack for after the test.', hi: 'अगर खाली पेट जांच होनी है, तो रात के खाने के बाद कुछ न खाएं। जांच के बाद के लिए नाश्ता साथ रखें।' },
    { en: 'Bring your sugar readings.', hi: 'अपनी शुगर की रीडिंग साथ लाएं।' },
  ],
  orthopaedics: [
    { en: 'Bring your X-ray or MRI reports.', hi: 'एक्स-रे या एमआरआई की रिपोर्ट साथ लाएं।' },
    { en: 'Wear loose, comfortable clothes.', hi: 'ढीले और आरामदायक कपड़े पहनें।' },
  ],
  ophthalmology: [
    { en: 'Bring the spectacles you use now.', hi: 'अभी जो चश्मा पहनते हैं, वह साथ लाएं।' },
    { en: 'Eye drops may blur your vision for a few hours, so come with someone.', hi: 'आंख की दवा से कुछ घंटे धुंधला दिख सकता है, इसलिए किसी के साथ आएं।' },
  ],
  dermatology: [
    { en: 'Bring the creams and medicines you have used.', hi: 'जो क्रीम और दवाइयां लगाई हैं, वे साथ लाएं।' },
  ],
  neurology: [
    { en: 'Bring brain scan reports and note when the problems happen.', hi: 'दिमाग की स्कैन रिपोर्ट लाएं और लिखें कि तकलीफ कब-कब होती है।' },
  ],
  ent: [
    { en: 'Bring any hearing test reports.', hi: 'सुनने की जांच की रिपोर्ट हो तो साथ लाएं।' },
  ],
  geriatrics: [
    { en: 'Bring all your medicines in one bag.', hi: 'अपनी सारी दवाइयां एक थैले में साथ लाएं।' },
    { en: 'Tell the doctor about falls, memory or sleep problems.', hi: 'गिरने, भूलने या नींद की तकलीफ के बारे में डॉक्टर को बताएं।' },
  ],
  dental: [
    { en: 'Tell the doctor if you take blood-thinning medicines.', hi: 'अगर खून पतला करने की दवा लेते हैं तो डॉक्टर को बताएं।' },
  ],
  pulmonology: [
    { en: 'Bring chest X-ray reports and your inhaler.', hi: 'छाती के एक्स-रे की रिपोर्ट और अपना इनहेलर साथ लाएं।' },
  ],
  nephrology: [
    { en: 'Bring kidney test reports (creatinine) and urine reports.', hi: 'किडनी की जांच (क्रिएटिनिन) और पेशाब की रिपोर्ट साथ लाएं।' },
  ],
};

export const EMERGENCY_NUMBERS = [
  { number: '108', label: { en: 'Ambulance', hi: 'एम्बुलेंस' } },
  { number: '112', label: { en: 'All emergencies', hi: 'सभी आपात स्थितियां' } },
  { number: '14567', label: { en: 'Elder Line (help for senior citizens)', hi: 'एल्डर लाइन (बुज़ुर्गों के लिए मदद)' } },
  { number: '14416', label: { en: 'Tele-MANAS (mental health help)', hi: 'टेली-मानस (मानसिक स्वास्थ्य सहायता)' } },
];

export const DISCLAIMER = {
  en: 'This is general information, not medical advice. Always follow your doctor.',
  hi: 'यह सामान्य जानकारी है, डॉक्टर की सलाह नहीं। हमेशा अपने डॉक्टर की बात मानें।',
};

export const SPOKEN_SUMMARY = {
  en: 'Take your old prescriptions and reports, and a list of your medicines. Keep a photo ID like Aadhaar too, in case the hospital asks for it. Reach 30 to 60 minutes early, and go to the registration counter first.',
  hi: 'पुराने पर्चे और रिपोर्ट, और दवाइयों की सूची साथ ले जाएं। आधार जैसा कोई फोटो पहचान पत्र भी रखें, अगर अस्पताल मांगे। 30 से 60 मिनट पहले पहुंचें और सबसे पहले पंजीकरण काउंटर पर जाएं।',
};
