// Hospital departments and the words people use for them.
// Word rules (see services/voice/lexicon.js):
//   "word*"   = any word that starts with "word"
//   "a + b"   = both parts appear somewhere in the sentence
// keywords = the department itself ("heart"), symptoms = how people describe a problem ("chest pain").
export const SPECIALTIES = [
  {
    id: 'general_medicine',
    icon: '🩺',
    names: { en: 'General Medicine', hi: 'सामान्य चिकित्सा' },
    keywords: [
      'general medicine', 'general physician', 'physician', 'general doctor', 'general opd', 'medicine department',
      'medicine opd', 'सामान्य चिकित्सा', 'जनरल मेडिसिन', 'फिजिशियन', 'सामान्य डॉक्टर', 'जनरल डॉक्टर', 'जनरल ओपीडी',
      'பொது மருத்துவ*', 'সাধারণ চিকিৎসা', 'జనరల్ మెడిసిన్', 'ಸಾಮಾನ್ಯ ವೈದ್ಯ*', 'ജനറൽ മെഡിസിൻ',
    ],
    symptoms: [
      'fever', 'cold', 'cough', 'weakness', 'vomiting', 'stomach pain', 'stomach ache', 'headache', 'body pain',
      'loose motion*', 'diarrhoea', 'diarrhea', 'blood pressure', 'bp', 'bukhar', 'bukhaar', 'jukam', 'zukam',
      'khansi', 'kamzori', 'ulti', 'pet + dard', 'sar + dard', 'sir + dard', 'badan + dard', 'dast',
      'बुखार', 'जुकाम', 'खांसी', 'कमजोरी', 'उल्टी', 'पेट + दर्द', 'सिर + दर्द', 'सर + दर्द', 'बदन + दर्द', 'दस्त',
      'ब्लड प्रेशर', 'बीपी', 'காய்ச்சல்*', 'இருமல்*', 'சளி', 'வயிற்று வலி', 'தலைவலி*', 'জ্বর', 'কাশি', 'সর্দি',
      'পেট ব্যথা', 'মাথা ব্যথা', 'జ్వరం', 'దగ్గు', 'జలుబు', 'కడుపు నొప్పి', 'తలనొప్పి', 'ಜ್ವರ*', 'ಕೆಮ್ಮು', 'ಶೀತ',
      'ಹೊಟ್ಟೆ ನೋವು', 'ತಲೆನೋವು', 'പനി*', 'ചുമ*', 'ജലദോഷ*', 'വയറുവേദന*', 'തലവേദന*', 'ताप', 'खोकला', 'તાવ', 'ખાંસી',
      'ਬੁਖਾਰ', 'ਖੰਘ', 'بخار', 'کھانسی', 'ଜ୍ୱର',
    ],
  },
  {
    id: 'cardiology',
    icon: '❤️',
    names: { en: 'Heart (Cardiology)', hi: 'दिल के रोग (कार्डियोलॉजी)' },
    keywords: [
      'heart', 'cardiology', 'cardiologist', 'cardiac', 'cardio', 'heart doctor', 'heart specialist', 'dil', 'hriday',
      'hruday', 'दिल', 'हृदय', 'हार्ट', 'कार्डियोलॉजी', 'कार्डियो', 'हृदय रोग', 'இதய*', 'ஹார்ட்', 'হৃদ*', 'হার্ট',
      'గుండె*', 'హృదయ*', 'ಹೃದಯ*', 'ಹಾರ್ಟ್', 'ഹൃദയ*', 'ഹാർട്ട്', 'हृदयरोग*', 'હૃદય*', 'હાર્ટ', 'ਦਿਲ', 'ਹਾਰਟ', 'دل',
      'ہارٹ', 'ହୃଦ*',
    ],
    symptoms: [
      'chest pain', 'chest + pain', 'palpitation*', 'heartbeat', 'heart beat', 'seene + dard', 'sine + dard',
      'seena + dard', 'chhati + dard', 'chati + dard', 'dhadkan', 'सीने + दर्द', 'सीना + दर्द', 'छाती + दर्द',
      'धड़कन', 'घबराहट', 'நெஞ்சு* + வலி*', 'বুক* + ব্যথা', 'ఛాతీ* + నొప్పి*', 'ಎದೆ* + ನೋವು*',
      'നെഞ്ചുവേദന*', 'छाती* + दुख*', 'છાતી* + દુખાવો', 'ਛਾਤੀ* + ਦਰਦ', 'سینے + درد',
      'chest + tight*', 'chest + heav*', 'chest + pressure', 'chest + hurt*', 'seene + jakad*', 'seene + bhari*',
      'seene + bhaari*', 'सीने + जकड़*', 'सीने + भारी*', 'छाती + जकड़*', 'छाती + भारी*',
    ],
    caution: {
      en: 'If the chest pain or tightness is strong, sudden, or spreads to the arm or jaw, call 108 right now.',
      hi: 'अगर सीने में तेज़ या अचानक दर्द या जकड़न हो, या वह बांह या जबड़े तक फैले, तो अभी 108 पर फोन करें।',
    },
  },
  {
    id: 'diabetology',
    icon: '🩸',
    names: { en: 'Diabetes (Sugar)', hi: 'मधुमेह (शुगर)' },
    keywords: [
      'diabetes', 'diabetic', 'diabetology', 'diabetologist', 'sugar', 'blood sugar', 'madhumeh', 'शुगर', 'मधुमेह',
      'डायबिटीज', 'நீரிழிவு*', 'சர்க்கரை*', 'சுகர்', 'ডায়াবেটিস', 'সুগার', 'মধুমেহ', 'డయాబెటిస్', 'షుగర్', 'మధుమేహ*',
      'ಮಧುಮೇಹ*', 'ಶುಗರ್', 'ಡಯಾಬಿಟಿಸ್', 'പ്രമേഹ*', 'ഷുഗർ', 'ડાયાબિટીસ', 'ਸ਼ੂਗਰ', 'شوگر', 'ذیابیطس',
    ],
    symptoms: [
      'frequent urination', 'baar + peshab', 'बार + पेशाब', 'excessive thirst', 'zyada + pyaas', 'ज्यादा + प्यास',
      'insulin', 'इंसुलिन',
    ],
  },
  {
    id: 'orthopaedics',
    icon: '🦴',
    names: { en: 'Bones & Joints (Orthopaedics)', hi: 'हड्डी रोग (ऑर्थोपेडिक्स)' },
    keywords: [
      'orthopaedics', 'orthopedics', 'orthopaedic', 'orthopedic', 'ortho', 'bone', 'bone doctor', 'haddi', 'haddiyon',
      'हड्डी', 'हड्डियों', 'ऑर्थो', 'எலும்பு*', 'হাড়*', 'ఎముక*', 'ಮೂಳೆ*', 'അസ്ഥി*', 'हाड*', 'હાડક*',
      'ਹੱਡੀ*', 'ہڈی*', 'ହାଡ*',
    ],
    symptoms: [
      'knee + pain', 'back + pain', 'joint*', 'fracture', 'sprain', 'arthritis', 'kamar + dard', 'ghutna', 'ghutne',
      'ghutno', 'ghutnon', 'jod + dard', 'jodo + dard', 'कमर + दर्द', 'घुटना', 'घुटने', 'घुटनों', 'जोड़* + दर्द', 'मोच',
      'फ्रैक्चर', 'गठिया', 'knee + hurt*', 'knee + ache*', 'knee + pain*', 'back + hurt*', 'backache', 'back ache',
      'hip + pain*', 'hip + hurt*', 'shoulder + pain*', 'shoulder + hurt*', 'neck + pain*',
      'முழங்கால்*', 'முதுகு வலி', 'হাঁটু*', 'మోకాల*', 'ಮಂಡಿ*', 'മുട്ടുവേദന*',
    ],
  },
  {
    id: 'ophthalmology',
    icon: '👁️',
    names: { en: 'Eye (Ophthalmology)', hi: 'आंख के रोग (नेत्र)' },
    keywords: [
      'eye', 'ophthalmology', 'ophthalmologist', 'eye doctor', 'eye specialist', 'aankh*', 'ankh*', 'netra', 'आंख*',
      'नेत्र', 'கண்', 'கண்ணு*', 'கண்கள்*', 'கண்ணில்*', 'கண் மருத்துவ*', 'চোখ*', 'కన్ను', 'కంటి*', 'ಕಣ್ಣು*',
      'ಕಣ್ಣಿನ*', 'കണ്ണ്*', 'കണ്ണിന്*', 'डोळ*', 'આંખ*', 'ਅੱਖ*', 'آنکھ*', 'ଆଖି*',
    ],
    symptoms: [
      'cataract', 'blurred vision', 'blurry', 'eyesight', 'motiyabind', 'dhundla', 'kam + dikh*', 'मोतियाबिंद',
      'धुंधला', 'कम + दिख*', 'चश्मा', 'chashma', 'spectacles', 'கண்புரை', 'ছানি', 'శుక్లం', 'തിമിര*', 'मोतीबिंदू',
    ],
  },
  {
    id: 'dermatology',
    icon: '🧴',
    names: { en: 'Skin (Dermatology)', hi: 'त्वचा रोग (स्किन)' },
    keywords: [
      'skin', 'dermatology', 'dermatologist', 'skin doctor', 'twacha', 'chamdi', 'त्वचा', 'स्किन', 'चमड़ी', 'चर्म',
      'தோல்*', 'ত্বক*', 'চামড়া*', 'చర్మ*', 'ಚರ್ಮ*', 'ചർമ*', 'ત્વચા*', 'ચામડી*', 'ਚਮੜੀ*', 'جلد',
    ],
    symptoms: [
      'itching', 'itch', 'rash', 'allergy', 'eczema', 'khujli', 'kharish', 'daad', 'खुजली', 'दाद', 'चकत्ते',
      'एलर्जी', 'அரிப்பு*', 'চুলকানি', 'దురద*', 'ತುರಿಕೆ*', 'ചൊറിച്ചിൽ*', 'खाज',
    ],
  },
  {
    id: 'neurology',
    icon: '🧠',
    names: { en: 'Brain & Nerves (Neurology)', hi: 'दिमाग व नसें (न्यूरोलॉजी)' },
    keywords: [
      'neurology', 'neurologist', 'neuro', 'brain', 'nerve*', 'nas', 'nason', 'dimag', 'dimaag', 'दिमाग',
      'मस्तिष्क', 'न्यूरो*', 'नस', 'नसों', 'மூளை*', 'நரம்பு*', 'মস্তিষ্ক*', 'স্নায়ু*', 'మెదడు*', 'నరాల*',
      'ಮೆದುಳು*', 'ನರರೋಗ*', 'തലച്ചോറ്*', 'നാഡി*', 'मेंदू*', 'મગજ*', 'ਦਿਮਾਗ*', 'دماغ*',
    ],
    symptoms: [
      'paralysis', 'stroke', 'fits', 'seizure*', 'epilepsy', 'numbness', 'migraine', 'tremor*', 'memory loss',
      'dizziness', 'chakkar', 'lakwa', 'laqwa', 'mirgi', 'jhunjhuni', 'लकवा', 'मिर्गी', 'चक्कर', 'झुनझुनी', 'सुन्न',
      'dizzy', 'giddy', 'giddiness', 'vertigo', 'sar + ghoom*', 'sir + ghoom*', 'सिर + घूम*', 'सर + घूम*',
      'माइग्रेन', 'பக்கவாத*', 'வலிப்பு*', 'পক্ষাঘাত*', 'খিঁচুনি', 'పక్షవాత*', 'మూర్ఛ*', 'ಪಾರ್ಶ್ವವಾಯು*', 'ಮೂರ್ಛೆ*',
      'പക്ഷാഘാത*', 'അപസ്മാര*',
    ],
    caution: {
      en: 'If face drooping, arm weakness or trouble speaking started just now, call 108 right away.',
      hi: 'अगर अभी-अभी चेहरा टेढ़ा हुआ है, बांह कमज़ोर हुई है या बोलने में दिक्कत है, तो तुरंत 108 पर फोन करें।',
    },
  },
  {
    id: 'ent',
    icon: '👂',
    names: { en: 'Ear, Nose, Throat (ENT)', hi: 'नाक, कान, गला (ईएनटी)' },
    keywords: [
      'ent', 'ear', 'nose', 'throat', 'ear doctor', 'kaan', 'naak', 'gala', 'कान', 'नाक', 'गला', 'गले', 'ईएनटी',
      'காது*', 'மூக்கு*', 'தொண்டை*', 'কান', 'নাক', 'গলা', 'చెవి*', 'ముక్కు*', 'గొంతు*', 'ಕಿವಿ*', 'ಮೂಗು*',
      'ಗಂಟಲು*', 'ചെവി*', 'മൂക്ക്*', 'തൊണ്ട*', 'કાન', 'નાક', 'ਕੰਨ', 'ਨੱਕ', 'کان', 'ناک', 'گلا',
    ],
    symptoms: [
      'hearing', 'deaf', 'sore throat', 'tonsil*', 'sinus', 'kam + sun*', 'sunai + nahi', 'behra', 'कम + सुन*',
      'बहरा', 'खराश', 'टॉन्सिल', 'साइनस',
    ],
  },
  {
    id: 'geriatrics',
    icon: '🧓',
    names: { en: 'Elderly Care (Geriatrics)', hi: 'बुज़ुर्ग देखभाल (जेरियाट्रिक्स)' },
    keywords: [
      'geriatrics', 'geriatric', 'geriatrician', 'elderly care', 'old age clinic', 'old age doctor',
      'buzurgon + doctor', 'बुजुर्गों + डॉक्टर', 'जेरियाट्रिक*', 'वृद्धावस्था', 'முதியோர் மருத்துவ*', 'বার্ধক্য*',
      'వృద్ధుల వైద్య*', 'ವೃದ್ಧಾಪ್ಯ*', 'വയോജന*',
    ],
    symptoms: ['memory problem*', 'forgetfulness', 'bhoolne', 'bhulne', 'भूलने', 'याददाश्त', 'falls', 'गिर जाना'],
  },
  {
    id: 'dental',
    icon: '🦷',
    names: { en: 'Teeth (Dental)', hi: 'दांत के रोग (डेंटल)' },
    keywords: [
      'dental', 'dentist', 'teeth', 'tooth', 'daant', 'dant', 'daat', 'दांत', 'दंत', 'डेंटल', 'डेंटिस्ट', 'பல்',
      'பற்கள்*', 'பல் மருத்துவ*', 'দাঁত*', 'দন্ত*', 'పళ్ళ*', 'పన్ను*', 'దంత*', 'ಹಲ್ಲು*', 'ದಂತ*', 'പല്ല്*', 'ദന്ത*',
      'दात', 'દાંત*', 'ਦੰਦ*', 'دانت*',
    ],
    symptoms: [
      'toothache', 'tooth + pain', 'gums', 'masoode', 'daant + dard', 'दांत + दर्द', 'मसूड़*', 'cavity', 'denture*',
      'nakli + daant', 'नकली दांत',
    ],
  },
  {
    id: 'pulmonology',
    icon: '🌬️',
    names: { en: 'Lungs & Breathing (Pulmonology)', hi: 'फेफड़े व सांस (पल्मोनोलॉजी)' },
    keywords: [
      'lung*', 'pulmonology', 'pulmonologist', 'chest doctor', 'chest specialist', 'tb', 'tuberculosis', 'phephde',
      'fefde', 'फेफड़*', 'टीबी', 'क्षय रोग', 'நுரையீரல்*', 'ফুসফুস*', 'ఊపిరితిత్తుల*', 'ಶ್ವಾಸಕೋಶ*', 'ശ്വാസകോശ*',
      'फुफ्फुस*', 'ફેફસ*', 'ਫੇਫੜ*', 'پھیپھڑ*',
    ],
    symptoms: [
      'asthma', 'breathless*', 'breathing + problem', 'shortness + breath', 'wheez*', 'inhaler', 'dama',
      'saans + phool*', 'saans + taklif', 'दमा', 'सांस + फूल*', 'सांस + तकलीफ', 'अस्थमा', 'இளைப்பு*', 'மூச்சு*',
      'শ্বাস*', 'হাঁপানি', 'శ్వాస*', 'ఆయాసం', 'ಉಸಿರಾಟ*', 'ಅಸ್ತಮಾ', 'ശ്വാസംമുട്ട*', 'ആസ്ത്മ',
    ],
  },
  {
    id: 'nephrology',
    icon: '💧',
    names: { en: 'Kidney (Nephrology)', hi: 'किडनी के रोग (नेफ्रोलॉजी)' },
    keywords: [
      'kidney*', 'nephrology', 'nephrologist', 'renal', 'dialysis', 'gurda', 'gurde', 'गुर्द*', 'किडनी', 'डायलिसिस',
      'சிறுநீரக*', 'কিডনি', 'বৃক্ক*', 'మూత్రపిండ*', 'కిడ్నీ', 'ಮೂತ್ರಪಿಂಡ*', 'ಕಿಡ್ನಿ', 'വൃക്ക*', 'കിഡ്നി',
      'मूत्रपिंड*', 'કિડની', 'ਗੁਰਦ*', 'ਕਿਡਨੀ', 'گردے', 'گردہ',
    ],
    symptoms: [
      'creatinine', 'swelling + feet', 'swollen feet', 'pair + sujan', 'pairon + sujan', 'पैर* + सूजन',
      'peshab + jalan', 'पेशाब + जलन', 'kidney stone', 'pathri', 'पथरी',
    ],
  },
];
