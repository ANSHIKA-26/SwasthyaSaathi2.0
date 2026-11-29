// Small word-matching engine plus the word lists the voice assistant understands.
//
// Pattern rules (patterns are cleaned with normalize() first, just like what the user says):
//   "chest pain"    -> these words next to each other
//   "aankh*"        -> any word that starts with "aankh" (aankh, aankhon, ...)
//   "pet + dard"    -> both parts appear somewhere in the sentence, in any order
// English words also match with "s"/"es" at the end (hospital -> hospitals).
import { normalize } from './normalize.js';

const LATIN_WORD = /^[a-z]+$/;
// Indian words change their ending when a suffix is added (மருத்துவர் -> மருத்துவரை),
// so a "word*" pattern drops a final virama / chillu letter before matching the start.
const SOFT_ENDING = /[\u094d\u09cd\u0a4d\u0acd\u0b4d\u0bcd\u0c4d\u0ccd\u0d4d\u0d7a-\u0d7f]$/u;

function compilePart(raw) {
  const text = raw.trim();
  const prefix = text.endsWith('*');
  const tokens = normalize(prefix ? text.slice(0, -1) : text).split(' ').filter(Boolean);
  if (prefix && tokens.length) {
    const last = tokens.length - 1;
    const stem = tokens[last].replace(SOFT_ENDING, '');
    if (stem) tokens[last] = stem;
  }
  return { tokens, prefix };
}

export function compilePattern(pattern) {
  const parts = pattern.split(' + ').map(compilePart).filter((part) => part.tokens.length > 0);
  const length = parts.reduce((sum, part) => sum + part.tokens.join(' ').length, 0);
  return { pattern, parts, length };
}

function tokenMatches(token, word, prefix) {
  if (token === undefined) return false;
  if (prefix) return token.startsWith(word);
  if (token === word) return true;
  return word.length > 2 && LATIN_WORD.test(word) && (token === `${word}s` || token === `${word}es`);
}

function partMatchesAt(part, tokens, start) {
  const last = part.tokens.length - 1;
  return part.tokens.every((word, j) => tokenMatches(tokens[start + j], word, j === last && part.prefix));
}

function findPart(part, tokens) {
  for (let i = 0; i + part.tokens.length <= tokens.length; i += 1) {
    if (partMatchesAt(part, tokens, i)) return [i, i + part.tokens.length];
  }
  return null;
}

export function matchPattern(compiled, tokens) {
  const spans = [];
  for (const part of compiled.parts) {
    const span = findPart(part, tokens);
    if (!span) return null;
    spans.push(span);
  }
  return { pattern: compiled.pattern, length: compiled.length, spans };
}

// entries: { key: [patterns] }. Finds which keys appear in a list of words.
export function createMatcher(entries) {
  const list = Object.entries(entries).map(([key, patterns]) => ({
    key,
    patterns: patterns.map(compilePattern).filter((compiled) => compiled.parts.length > 0),
  }));

  const bestFor = (entry, tokens) => {
    let best = null;
    for (const compiled of entry.patterns) {
      const found = matchPattern(compiled, tokens);
      if (found && (!best || found.length > best.length)) best = found;
    }
    return best;
  };

  const all = (tokens) =>
    list
      .map((entry) => {
        const found = bestFor(entry, tokens);
        return found ? { key: entry.key, ...found } : null;
      })
      .filter(Boolean)
      .sort((a, b) => b.length - a.length);

  // The longest one-part pattern that starts exactly at word number i.
  const at = (tokens, i) => {
    let best = null;
    for (const entry of list) {
      for (const compiled of entry.patterns) {
        if (compiled.parts.length !== 1) continue;
        const part = compiled.parts[0];
        if (partMatchesAt(part, tokens, i) && (!best || part.tokens.length > best.size)) {
          best = { key: entry.key, size: part.tokens.length };
        }
      }
    }
    return best;
  };

  return {
    all,
    best: (tokens) => all(tokens)[0] ?? null,
    has: (tokens, key) => {
      const entry = list.find((item) => item.key === key);
      return Boolean(entry && bestFor(entry, tokens));
    },
    at,
  };
}

export function createWordList(patterns) {
  const matcher = createMatcher({ match: patterns });
  return {
    test: (tokens) => matcher.all(tokens).length > 0,
    find: (tokens) => matcher.best(tokens),
    at: (tokens, i) => matcher.at(tokens, i)?.size ?? 0,
  };
}

// ---------------------------------------------------------------------------
// Word lists. Roman Hindi ("Hinglish") is included because many people type that way.
// ---------------------------------------------------------------------------
// "No" words. The Hindi "na" is left out here because it is often only a soft ending ("kar do na" = "please do").
const REFUSE_WORDS = [
  'no', 'nope', 'nah', 'dont', "don't", 'do not', 'not now', 'never mind', 'deny', 'wrong', 'nahi', 'nahin', 'nai',
  'mat', 'mat karo', 'rehne do', 'rahne do', 'galat', 'नहीं', 'नही', 'मत', 'मत करो', 'रहने दो', 'गलत', 'இல்லை',
  'வேண்டாம்', 'வேணாம்', 'না', 'లేదు', 'వద్దు', 'ಇಲ್ಲ', 'ಬೇಡ', 'ഇല്ല', 'വേണ്ട', 'नाही', 'नको', 'ના', 'નહીં', 'નથી',
  'ਨਹੀਂ', 'ਨਹੀ', 'نہیں', 'نا', 'نہ', 'ନା', 'ନାହିଁ',
];
const CANCEL_WORDS = [
  // Speech-to-text writes "रद्द" as रद्द, रद or रद्ध.
  'cancel*', 'radd', 'रद*', 'कैंसल', 'कैंसिल', 'ரத்து*', 'বাতিল*', 'రద్దు*', 'ರದ್ದು*', 'റദ്ദ*', 'રદ*', 'ਰੱਦ',
  'منسوخ', 'کینسل', 'ବାତିଲ*',
];

export const VOCAB = {
  emergency: createWordList([
    'emergency', 'emergancy', 'ambulance', 'heart attack', 'not breathing', 'cannot breathe', 'can not breathe',
    'cant breathe', 'unable to breathe', 'unconscious', 'fainted', 'collapsed', 'accident', 'heavy bleeding',
    'severe bleeding', 'bleeding heavily', 'suicide', 'poison*', '108', '112', 'behosh', 'bachao',
    'dil ka daura', 'saans nahi aa*', 'saans nahi le*', 'saans nahin aa*', 'khoon beh*', 'zehar', 'jahar',
    // Chest trouble together with dizziness or sweating can be a heart attack.
    'chest + dizz*', 'chest + sweat*', 'chest + giddy', 'seene + chakkar', 'seene + pasin*', 'seene + paseen*',
    'chhati + chakkar', 'सीने + चक्कर', 'सीने + पसीन*', 'छाती + चक्कर', 'छाती + पसीन*',
    // Speech-to-text writes "emergency" and "ambulance" in many ways (इमर्जेंसी, एमरजन्सी, एम्बूलेंस, ...).
    'आपातकाल*', 'आपात', 'इमरज*', 'इमर्ज*', 'एमरज*', 'एमर्ज*', 'एम्बुल*', 'एम्बूल*', 'एम्ब्युल*', 'एम्ब्यूल*',
    'एंबुल*', 'एंबूल*', 'बेहोश', 'बचाओ', 'दिल का दौरा',
    'सांस नहीं आ*', 'सांस नहीं ले*', 'खून बह*', 'दुर्घटना', 'एक्सीडेंट', 'जहर',
    'அவசர*', 'ஆம்புலன்ஸ்', 'மயக்க*', 'மாரடைப்பு*', 'জরুরি', 'জরুরী', 'অ্যাম্বুলেন্স', 'অজ্ঞান',
    'అత్యవసర*', 'అంబులెన్స్', 'గుండెపోటు', 'ತುರ್ತು*', 'ಆಂಬ್ಯುಲೆನ್ಸ್', 'ಹೃದಯಾಘಾತ*', 'അടിയന്തര*', 'ആംബുലൻസ്',
    'ഹൃദയാഘാത*', 'आणीबाणी', 'रुग्णवाहिका', 'ઇમરજન્સી', 'એમ્બ્યુલન્સ', 'બેભાન', 'ਐਮਰਜੈਂਸੀ', 'ਐਂਬੂਲੈਂਸ', 'ਬੇਹੋਸ਼',
    'ایمرجنسی', 'ایمبولینس', 'بےہوش', 'بے ہوش', 'ଜରୁରୀ', 'ଆମ୍ବୁଲାନ୍ସ',
  ]),
  stop: createWordList([
    'stop', 'stop it', 'stop speaking', 'stop talking', 'be quiet', 'quiet', 'silence', 'shut up', 'enough', 'pause',
    'mute', 'ruko', 'ruk jao', 'rukiye', 'bas', 'bas karo', 'chup', 'chup ho jao', 'band karo',
    'रुको', 'रुक जाओ', 'रुकिए', 'बस', 'बस करो', 'चुप', 'बंद करो', 'நிறுத்து*', 'போதும்', 'থামো', 'থামুন', 'চুপ',
    'ఆపు*', 'ఆపండి', 'ನಿಲ್ಲಿಸು*', 'ಸಾಕು', 'നിർത്ത്*', 'മതി', 'थांबा', 'थांब', 'બંધ કરો', 'બસ', 'ਰੁਕੋ', 'ਬੱਸ',
    'رکو', 'بس', 'چپ',
  ]),
  repeat: createWordList([
    'repeat', 'repeat that', 'say again', 'say that again', 'again', 'once more', 'one more time', 'pardon',
    'what did you say', 'didnt hear', 'did not hear', 'phir se', 'fir se', 'phirse', 'firse', 'dobara', 'dubara',
    'dobaara', 'kya kaha', 'phir bolo', 'fir bolo', 'ek baar aur', 'ek baar phir',
    'फिर से', 'फिरसे', 'दोबारा', 'दुबारा', 'क्या कहा', 'फिर बोलो', 'एक बार और', 'एक बार फिर',
    'மீண்டும்', 'திரும்ப* சொல்*', 'আবার', 'మళ్ళీ', 'మళ్లీ', 'ಮತ್ತೆ', 'ಮತ್ತೊಮ್ಮೆ', 'വീണ്ടും', 'पुन्हा', 'ફરીથી',
    'ਦੁਬਾਰਾ', 'ਫਿਰ ਤੋਂ', 'دوبارہ', 'پھر سے', 'ପୁଣି',
  ]),
  yes: createWordList([
    'yes', 'yeah', 'yep', 'yup', 'ok', 'okay', 'okk', 'sure', 'confirm', 'confirmed', 'correct', 'right', 'go ahead',
    'please do', 'do it', 'allow', 'proceed', 'fine', 'alright', 'all right', 'of course', 'book it', 'yes please',
    'haan', 'han', 'haa', 'ha', 'haanji', 'haan ji', 'ji', 'ji haan', 'theek hai', 'thik hai', 'theek', 'thik', 'sahi',
    'kar do', 'kardo', 'karo', 'kijiye', 'chalega', 'bilkul', 'book karo', 'book kar do', 'confirm karo', 'pakka',
    'हां', 'हा', 'जी', 'जी हां', 'हांजी', 'ठीक है', 'ठीक', 'सही', 'कर दो', 'करो', 'कीजिए', 'कीजिये', 'चलेगा',
    'बिल्कुल', 'बिलकुल', 'बुक करो', 'बुक कर दो', 'पक्का', 'ஆம்', 'ஆமா', 'சரி', 'ஓகே', 'হ্যাঁ', 'হ্যা', 'ঠিক আছে',
    'আচ্ছা', 'అవును', 'సరే', 'ఓకే', 'ಹೌದು', 'ಸರಿ', 'ಓಕೆ', 'അതെ', 'ശരി', 'ഓക്കേ', 'होय', 'हो', 'ठीक आहे', 'चालेल',
    'હા', 'બરાબર', 'ઠીક છે', 'ਹਾਂ', 'ਠੀਕ ਹੈ', 'ہاں', 'جی', 'ٹھیک ہے', 'جی ہاں', 'ହଁ', 'ଠିକ ଅଛି',
  ]),
  no: createWordList([...REFUSE_WORDS, 'na', 'naa', 'ना', ...CANCEL_WORDS]),
  // "No, keep it", after the app asks "Shall I cancel this appointment?". There, "cancel" means yes.
  refuse: createWordList([...REFUSE_WORDS, 'keep', 'keep it', 'rakho', 'rakh do', 'रखो', 'रख दो']),
  cancelWord: createWordList(CANCEL_WORDS),
  home: createWordList([
    'home', 'home page', 'home screen', 'main menu', 'main page', 'start over', 'go home', 'होम', 'होम पेज',
    'मुख्य पेज', 'शुरुआत', 'முகப்பு*', 'হোম', 'హోమ్', 'ಮುಖಪುಟ', 'ഹോം', 'मुख्यपृष्ठ', 'હોમ', 'ਹੋਮ', 'ہوم',
  ]),
  back: createWordList([
    'back', 'go back', 'previous', 'peeche', 'pichhe', 'piche', 'wapas', 'vapas', 'पीछे', 'वापस', 'पिछला',
    'பின்னால்*', 'பின்செல்*', 'পিছনে', 'ফিরে', 'వెనక్కి', 'ಹಿಂದೆ', 'പിന്നോട്ട്*', 'मागे', 'પાછળ', 'પાછા', 'ਪਿੱਛੇ',
    'ਵਾਪਸ', 'واپس', 'پیچھے',
  ]),
  appointment: createWordList([
    'appointment*', 'apointment*', 'appoinment*', 'appointmnet', 'booking*', 'slot', 'token', 'opd ticket', 'opd slip',
    'parchi', 'अपॉइं*', 'अपॉइन*', 'अपोइं*', 'अपोइन*', 'अप्वाइं*', 'एपॉइं*', 'एपोइं*', 'बुकिंग', 'मुलाकात', 'स्लॉट', 'पर्ची', 'टोकन',
    'அப்பாயின்ட்மென்ட்*', 'அப்பாயிண்ட்மெண்ட்*', 'முன்பதிவு*', 'অ্যাপয়েন্টমেন্ট*', 'বুকিং', 'అపాయింట్‌మెంట్*',
    'బుకింగ్', 'ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್*', 'ಬುಕಿಂಗ್', 'അപ്പോയിന്റ്മെന്റ്*', 'ബുക്കിംഗ്', 'એપોઇન્ટમેન્ટ', 'બુકિંગ',
    'ਅਪਾਇੰਟਮੈਂਟ', 'ਬੁਕਿੰਗ', 'اپائنٹمنٹ', 'بکنگ', 'ملاقات',
  ]),
  // Words that mean "show me / mine" (for "show my appointments").
  mine: createWordList([
    'my', 'mine', 'show', 'list', 'see', 'view', 'check', 'upcoming', 'booked', 'cancel', 'all', 'mera', 'meri',
    'mere', 'dikhao', 'dikha', 'dikhaiye', 'dekh*', 'batao', 'radd', 'मेरा', 'मेरी', 'मेरे', 'दिखा*', 'देख*',
    'बताओ', 'बताइए', 'रद्द', 'कैंसल', 'कैंसिल', 'என்னுடைய', 'எனது', 'காட்டு*', 'আমার', 'দেখাও', 'দেখান', 'నా',
    'చూపించు', 'చూపండి', 'ನನ್ನ', 'ತೋರಿಸು', 'ತೋರಿಸಿ', 'എന്റെ', 'കാണിക്കൂ', 'माझी', 'माझे', 'माझ्या', 'माझा',
    'दाखवा', 'મારી', 'મારા', 'મારું', 'બતાવો', 'ਮੇਰੀ', 'ਮੇਰਾ', 'ਮੇਰੇ', 'ਦਿਖਾਓ', 'میری', 'میرا', 'میرے', 'دکھاؤ',
  ]),
  book: createWordList([
    'book', 'reserve', 'बुक', 'புக்', 'பதிவு செய்*', 'বুক', 'బుక్', 'ಬುಕ್', 'ബുക്ക്', 'બુક', 'ਬੁੱਕ', 'ਬੁਕ', 'بک',
  ]),
  guidance: createWordList([
    'what to carry', 'what should i carry', 'what to bring', 'what should i bring', 'what to take', 'what documents',
    'document', 'documents', 'carry', 'bring + what', 'tips', 'tip', 'guidance', 'prepare', 'preparation',
    'before visit', 'before going', 'pre visit', 'checklist', 'kya le jaana', 'kya le jana', 'kya lekar',
    'kya le kar', 'kya laana', 'kya lana', 'kya leke', 'taiyari', 'tayari', 'kagaz', 'kaagaz', 'kagzat', 'dastavez',
    'dastavej', 'sujhav', 'क्या ले जा*', 'क्या लेकर', 'क्या ले कर', 'क्या लाना', 'क्या लाएं', 'तैयारी', 'कागज*',
    'क्या + साथ ले जा*', 'क्या + साथ लेकर', 'kya + saath le ja*', 'kya + sath le ja*', 'kya + saath lekar',
    'kya + sath lekar',
    'दस्तावेज*', 'सुझाव', 'என்ன + எடுத்து*', 'ஆவண*', 'குறிப்புகள்', 'কি + নিয়ে', 'কী + নিয়ে', 'কাগজ*', 'নথি*',
    'প্রস্তুতি', 'ఏమి + తీసుకెళ్*', 'పత్రాలు', 'ದಾಖಲೆ*', 'ತಯಾರಿ', 'എന്ത് + കൊണ്ടുപോക*', 'രേഖ*', 'काय + घेऊन',
    'कागदपत्र*', 'तयारी', 'શું + લઈ*', 'કાગળ*', 'દસ્તાવેજ*', 'તૈયારી', 'ਕੀ + ਲੈ*', 'ਕਾਗਜ਼*', 'ਤਿਆਰੀ', 'کیا + لے*',
    'کاغذ*', 'دستاویز*', 'تیاری',
  ]),
  opd: createWordList([
    'opd', 'o p d', 'outpatient', 'out patient', 'timing', 'timings', 'opening hours', 'working hours',
    'visiting hours', 'schedule', 'time table', 'timetable', 'when + open*', 'open today', 'open now', 'which days',
    'which day', 'what days', 'kab + khul*', 'kab + baith*', 'kab + milte', 'kab + milenge', 'kis din',
    'kaun se din', 'khula hai', 'khuli hai', 'ओपीडी', 'टाइमिंग', 'कब + खुल*', 'कब + बैठ*', 'कब + मिल*', 'किस दिन',
    'कौन से दिन', 'कौनसे दिन', 'खुला है', 'खुली है', 'ஓபிடி', 'எப்போது + திற*', 'ওপিডি', 'কখন + খোল*', 'ఓపీడీ',
    'ఓపిడి', 'ఎప్పుడు + తెర*', 'ಒಪಿಡಿ', 'ಯಾವಾಗ + ತೆರೆ*', 'ഒപി', 'ഒപിഡി', 'എപ്പോൾ + തുറ*', 'कधी + उघड*',
    'ઓપીડી', 'ક્યારે + ખુલ*', 'ਓਪੀਡੀ', 'ਕਦੋਂ + ਖੁੱਲ*', 'او پی ڈی', 'اوپی ڈی', 'کب + کھل*', 'اوقات',
  ]),
  help: createWordList([
    'help', 'what can you do', 'how to use', 'how does this work', 'madad', 'sahayata', 'kya kar sakte',
    'मदद', 'सहायता', 'क्या कर सकते', 'உதவி*', 'সাহায্য', 'సహాయ*', 'ಸಹಾಯ*', 'സഹായ*', 'मदत', 'મદદ', 'ਮਦਦ', 'مدد',
    'ସାହାଯ୍ୟ',
  ]),
  next: createWordList([
    'next', 'continue', 'proceed', 'go on', 'move on', 'aage', 'aagey', 'aage badho', 'agla', 'jaari', 'आगे',
    'आगे बढ़ो', 'अगला', 'जारी', 'அடுத்து', 'அடுத்தது', 'தொடர*', 'পরবর্তী', 'এগিয়ে', 'తదుపరి', 'ముందుకు', 'ಮುಂದೆ',
    'ಮುಂದಿನ', 'അടുത്തത്', 'തുടരുക', 'पुढे', 'पुढील', 'આગળ', 'ਅੱਗੇ', 'آگے', 'اگلا',
  ]),
  search: createWordList([
    'hospital*', 'hospitl', 'aspatal', 'asptal', 'haspatal', 'clinic*', 'dispensary', 'health centre',
    'health center', 'medical college', 'doctor*', 'dr', 'daktar', 'find', 'search', 'look for', 'locate',
    'where is', 'treatment', 'ilaaj', 'ilaj', 'checkup', 'check up', 'dhundo', 'dhoondo', 'dhundho', 'khojo',
    'dikhana', 'dikhane', 'अस्पताल*', 'हॉस्पिटल', 'दवाखाना', 'क्लिनिक', 'डॉक्टर', 'चिकित्सक', 'वैद्य', 'इलाज',
    'खोज*', 'ढूंढ*', 'दिखाना', 'दिखाने', 'स्वास्थ्य केंद्र', 'चेकअप', 'மருத்துவமனை*', 'ஆஸ்பத்திரி*', 'ஹாஸ்பிடல்*',
    'டாக்டர்*', 'மருத்துவர்*', 'சிகிச்சை*', 'হাসপাতাল*', 'ডাক্তার*', 'চিকিৎসা*', 'ఆసుపత్రి*', 'హాస్పిటల్*',
    'దవాఖాన*', 'డాక్టర్*', 'చికిత్స*', 'ಆಸ್ಪತ್ರೆ*', 'ಹಾಸ್ಪಿಟಲ್*', 'ಡಾಕ್ಟರ್*', 'ಚಿಕಿತ್ಸೆ*', 'ആശുപത്രി*',
    'ഹോസ്പിറ്റൽ*', 'ഡോക്ടർ*', 'ചികിത്സ*', 'रुग्णालय*', 'इस्पितळ*', 'दवाखान*', 'હોસ્પિટલ*', 'દવાખાન*', 'ડૉક્ટર*',
    'ડોક્ટર*', 'ਹਸਪਤਾਲ*', 'ਡਾਕਟਰ*', 'ਇਲਾਜ', 'ہسپتال*', 'اسپتال*', 'ہاسپٹل*', 'ڈاکٹر*', 'علاج', 'ହସ୍ପିଟାଲ*',
    'ଡାକ୍ତରଖାନା*', 'ଡାକ୍ତର*',
  ]),
  nearMe: createWordList([
    'near me', 'nearby', 'nearest', 'close to me', 'close by', 'closest', 'around me', 'around here', 'near here',
    'my location', 'current location', 'my area', 'where i am', 'near my home', 'near my house', 'paas', 'pass',
    'aas paas', 'aaspaas', 'aaspas', 'nazdeek', 'najdeek', 'nazdik', 'najdik', 'kareeb', 'karib', 'qareeb',
    'पास', 'आसपास', 'आस पास', 'नजदीक', 'नजदीकी', 'करीब', 'அருகில்*', 'அருகே', 'பக்கத்தில்*', 'கிட்ட', 'কাছে',
    'কাছাকাছি', 'নিকটবর্তী', 'దగ్గర*', 'సమీప*', 'ಹತ್ತಿರ*', 'ಸಮೀಪ*', 'അടുത്ത്', 'അടുത്തുള്ള', 'സമീപ*', 'जवळ*',
    'નજીક*', 'પાસે', 'ਨੇੜੇ', 'ਨਜ਼ਦੀਕ*', 'ਕੋਲ', 'نزدیک*', 'قریب*', 'پاس', 'ପାଖ*', 'ନିକଟ*',
  ]),
  government: createWordList([
    'government', 'govt', 'goverment', 'gov', 'sarkari', 'sarkaari', 'public hospital', 'civil hospital',
    'सरकारी', 'राजकीय', 'शासकीय', 'அரசு*', 'அரசாங்க*', 'সরকারি', 'সরকারী', 'ప్రభుత్వ*', 'ಸರ್ಕಾರಿ', 'സർക്കാർ*',
    'સરકારી', 'ਸਰਕਾਰੀ', 'سرکاری', 'ସରକାରୀ',
  ]),
  languageWord: createWordList([
    'language', 'bhasha', 'bhaasha', 'भाषा', 'भाशा',  'மொழி*', 'ভাষা', 'భాష*', 'ಭಾಷೆ*', 'ഭാഷ*', 'ભાષા', 'ਭਾਸ਼ਾ', 'زبان',
    'ଭାଷା',
  ]),
  languageCue: createWordList([
    'language', 'bhasha', 'bhaasha', 'speak', 'talk', 'reply', 'switch', 'change', 'mein bolo', 'me bolo',
    'mein baat', 'bolo', 'boliye', 'भाषा', 'भाशा', 'बोलो', 'बोलिए', 'बात करो', 'में', 'मொழி*', 'மொழி*', 'ভাষা', 'భాష*',
    'ಭಾಷೆ*', 'ഭാഷ*', 'ભાષા', 'ਭਾਸ਼ਾ', 'زبان', 'ଭାଷା',
  ]),
  today: createWordList([
    'today', 'aaj', 'आज', 'இன்று', 'இன்னைக்கு', 'আজ', 'আজকে', 'ఈరోజు', 'ఈ రోజు', 'ಇಂದು', 'ಇವತ್ತು', 'ഇന്ന്',
    'આજે', 'ਅੱਜ', 'آج', 'ଆଜି',
  ]),
  tomorrow: createWordList([
    'tomorrow', 'tommorow', 'tomorow', 'kal', 'कल', 'நாளை', 'நாளைக்கு', 'আগামীকাল', 'কাল', 'কালকে', 'రేపు',
    'ನಾಳೆ', 'നാളെ', 'उद्या', 'આવતીકાલે', 'કાલે', 'ਕੱਲ੍ਹ', 'ਕੱਲ', 'کل', 'କାଲି',
  ]),
  dayAfterTomorrow: createWordList([
    'day after tomorrow', 'parso', 'parson', 'परसों', 'நாளை மறுநாள்', 'நாளன்னைக்கு', 'পরশু', 'ఎల్లుండి',
    'ನಾಡಿದ್ದು', 'മറ്റന്നാൾ', 'परवा', 'પરમ દિવસે', 'ਪਰਸੋਂ', 'پرسوں',
  ]),
  // Word said right AFTER an hour number: "10 baje", "10 am", "10 மணிக்கு".
  timeCue: createWordList([
    'baje', 'bje', 'bajay', 'bajey', 'oclock', 'o clock', 'am', 'pm', 'a m', 'p m', 'बजे', 'बजकर', 'மணி*', 'টা',
    'টায়', 'টার', 'গంటల*', 'గంటలకు', 'ಗಂಟೆ*', 'മണി*', 'वाजता', 'वाजे', 'વાગ્યે', 'વાગે', 'ਵਜੇ', 'بجے',
  ]),
  morning: createWordList([
    'am', 'a m', 'morning', 'subah', 'subha', 'savere', 'savera', 'सुबह', 'सवेरे', 'காலை*', 'সকাল*', 'ఉదయం',
    'ಬೆಳಿಗ್ಗೆ', 'രാവിലെ', 'सकाळी', 'સવારે', 'ਸਵੇਰੇ', 'صبح',
  ]),
  afternoon: createWordList([
    'pm', 'p m', 'afternoon', 'evening', 'dopahar', 'dopehar', 'shaam', 'sham', 'दोपहर', 'शाम',
    'மதியம்', 'மாலை', 'দুপুর*', 'বিকেল*', 'మధ్యాహ్నం', 'సాయంత్రం', 'ಮಧ್ಯಾಹ್ನ', 'ಸಂಜೆ', 'ഉച്ച*',
    'വൈകുന്നേരം', 'दुपारी', 'संध्याकाळी', 'બપોરે', 'સાંજે', 'ਦੁਪਹਿਰ', 'ਸ਼ਾਮ', 'دوپہر', 'شام',
  ]),
  // "raat 9 baje" is 9 PM but "raat 3 baje" is 3 AM, so night is not the same as afternoon.
  night: createWordList([
    'night', 'raat', 'रात', 'रात्रि', 'இரவு*', 'রাত*', 'రాత్రి', 'ರಾತ್ರಿ', 'രാത്രി', 'रात्री', 'રાત*', 'ਰਾਤ', 'رات',
  ]),
  halfPast: createWordList(['saade', 'sade', 'saadhe', 'sadhe', 'साढ़े', 'half past']),
  ageWord: createWordList([
    'age', 'aged', 'years', 'year', 'yrs', 'yr', 'old', 'saal', 'sal', 'varsh', 'baras', 'umar', 'umr', 'umra',
    'aayu', 'उम्र', 'साल', 'वर्ष', 'बरस', 'आयु', 'வயது*', 'வருடம்*', 'বয়স*', 'বছর*', 'వయస్సు*', 'వయసు*',
    'సంవత్సరా*', 'ವಯಸ್ಸು*', 'ವರ್ಷ*', 'വയസ്സ്*', 'വയസ്*', 'വർഷ*', 'वय', 'वर्षे', 'ઉંમર', 'વર્ષ*', 'ਉਮਰ', 'ਸਾਲ*',
    'عمر', 'سال', 'برس',
  ]),
  numberWord: createWordList([
    'number', 'no', 'num', 'option', 'vikalp', 'विकल्प', 'नंबर', 'नम्बर', 'क्रमांक', 'நம்பர்', 'எண்', 'নম্বর', 'నంబర్', 'ನಂಬರ್', 'നമ്പർ',
    'નંબર', 'ਨੰਬਰ', 'نمبر',
  ]),
  wala: createWordList(['wala', 'wali', 'wale', 'waala', 'waali', 'vala', 'vali', 'वाला', 'वाली', 'वाले']),
};

// Position words for picking from a list: "the second one", "दूसरा वाला".
export const ORDINAL_WORDS = createMatcher({
  1: ['first', '1st', 'pehla', 'pahla', 'pehli', 'pahli', 'pehle wala', 'pehle vala', 'पहला', 'पहली', 'पहले वाला',
    'प्रथम', 'முதலாவது', 'முதல் ஒன்று', 'প্রথম*', 'మొదటి*', 'ಮೊದಲ*', 'ഒന്നാമ*', 'ആദ്യ*', 'पहिला', 'पहिली',
    'પહેલ*', 'પ્રથમ', 'ਪਹਿਲ*', 'پہلا', 'پہلی', 'ପ୍ରଥମ'],
  2: ['second', '2nd', 'doosra', 'dusra', 'doosri', 'dusri', 'doosre', 'dusre', 'दूसरा', 'दूसरी', 'दूसरे',
    'द्वितीय', 'இரண்டாவது', 'இரண்டாம்', 'দ্বিতীয়*', 'రెండవ*', 'రెండో', 'ಎರಡನೇ', 'ಎರಡನೆಯ', 'രണ്ടാമ*', 'दुसरा',
    'दुसरी', 'બીજ*', 'ਦੂਜ*', 'دوسرا', 'دوسری', 'دوسرے', 'ଦ୍ୱିତୀୟ'],
  3: ['third', '3rd', 'teesra', 'tisra', 'teesri', 'tisri', 'teesre', 'tisre', 'तीसरा', 'तीसरी', 'तीसरे', 'तृतीय',
    'மூன்றாவது', 'மூன்றாம்', 'তৃতীয়', 'మూడవ', 'మూడో', 'ಮೂರನೇ', 'ಮೂರನೆಯ', 'മൂന്നാമ*', 'तिसरा', 'तिसरी', 'ત્રીજ*',
    'ਤੀਜ*', 'تیسرا', 'تیسری', 'تیسرے', 'ତୃତୀୟ'],
  4: ['fourth', '4th', 'chautha', 'chauthi', 'chauthe', 'चौथा', 'चौथी', 'चौथे', 'நான்காவது', 'நான்காம்', 'চতুর্থ',
    'నాలుగవ', 'నాలుగో', 'ನಾಲ್ಕನೇ', 'നാലാമ*', 'ચોથ*', 'ਚੌਥ*', 'چوتھا', 'چوتھی', 'ଚତୁର୍ଥ'],
  5: ['fifth', '5th', 'paanchva', 'panchva', 'paanchvi', 'panchvi', 'paanchvan', 'पांचवा', 'पांचवां', 'पांचवी',
    'पांचवीं', 'ஐந்தாவது', 'ஐந்தாம்', 'পঞ্চম', 'ఐదవ', 'ఐదో', 'ಐದನೇ', 'അഞ്ചാമ*', 'पाचवा', 'पाचवी', 'પાંચમ*',
    'ਪੰਜਵ*', 'پانچواں', 'پانچویں', 'ପଞ୍ଚମ'],
  last: ['last', 'aakhri', 'akhri', 'aakhiri', 'antim', 'आखिरी', 'अंतिम', 'கடைசி*', 'শেষ*', 'చివరి*', 'ಕೊನೆಯ*',
    'അവസാന*', 'शेवटच*', 'છેલ્લ*', 'ਆਖਰੀ', 'آخری', 'ଶେଷ*'],
});

// Plain counting words. Used for picking only in short sentences ("number two", "do wala").
export const CARDINAL_WORDS = createMatcher({
  1: ['one', 'ek', 'एक', 'ஒன்று', 'ஒண்ணு', 'এক', 'ఒకటి', 'ಒಂದು', 'ഒന്ന്', 'એક', 'ਇੱਕ', 'ایک', 'ଏକ'],
  2: ['two', 'do', 'दो', 'இரண்டு', 'ரெண்டு', 'দুই', 'రెండు', 'ಎರಡು', 'രണ്ട്', 'दोन', 'બે', 'ਦੋ', 'دو', 'ଦୁଇ'],
  3: ['three', 'teen', 'तीन', 'மூன்று', 'மூணு', 'তিন', 'మూడు', 'ಮೂರು', 'മൂന്ന്', 'ત્રણ', 'ਤਿੰਨ', 'تین', 'ତିନି'],
  4: ['four', 'char', 'chaar', 'चार', 'நான்கு', 'நாலு', 'চার', 'నాలుగు', 'ನಾಲ್ಕು', 'നാല്', 'ચાર', 'ਚਾਰ', 'چار'],
  5: ['five', 'paanch', 'panch', 'पांच', 'ஐந்து', 'அஞ்சு', 'পাঁচ', 'ఐదు', 'ಐದು', 'അഞ്ച്', 'पाच', 'પાંચ', 'ਪੰਜ', 'پانچ'],
});

// Hour words for times like "das baje" / "दस बजे" / "ten o clock".
export const HOUR_WORDS = createMatcher({
  1: ['one', 'ek', 'एक'],
  2: ['two', 'do', 'दो'],
  3: ['three', 'teen', 'तीन'],
  4: ['four', 'char', 'chaar', 'चार'],
  5: ['five', 'paanch', 'panch', 'पांच'],
  6: ['six', 'chhe', 'chhah', 'che', 'छह', 'छः', 'छ'],
  7: ['seven', 'saat', 'सात'],
  8: ['eight', 'aath', 'आठ'],
  9: ['nine', 'nau', 'नौ'],
  10: ['ten', 'das', 'दस'],
  11: ['eleven', 'gyarah', 'gyara', 'ग्यारह'],
  12: ['twelve', 'barah', 'bara', 'बारह', 'noon'],
});

// Hindi counting words, so an age said in words is understood ("उम्र अड़सठ साल" = 68).
// Index + 1 is the number; a few common other spellings follow.
const HINDI_NUMBER_WORDS = [
  'एक', 'दो', 'तीन', 'चार', 'पांच', 'छह', 'सात', 'आठ', 'नौ', 'दस',
  'ग्यारह', 'बारह', 'तेरह', 'चौदह', 'पंद्रह', 'सोलह', 'सत्रह', 'अठारह', 'उन्नीस', 'बीस',
  'इक्कीस', 'बाईस', 'तेईस', 'चौबीस', 'पच्चीस', 'छब्बीस', 'सत्ताईस', 'अट्ठाईस', 'उनतीस', 'तीस',
  'इकतीस', 'बत्तीस', 'तैंतीस', 'चौंतीस', 'पैंतीस', 'छत्तीस', 'सैंतीस', 'अड़तीस', 'उनतालीस', 'चालीस',
  'इकतालीस', 'बयालीस', 'तैंतालीस', 'चवालीस', 'पैंतालीस', 'छियालीस', 'सैंतालीस', 'अड़तालीस', 'उनचास', 'पचास',
  'इक्यावन', 'बावन', 'तिरपन', 'चौवन', 'पचपन', 'छप्पन', 'सत्तावन', 'अट्ठावन', 'उनसठ', 'साठ',
  'इकसठ', 'बासठ', 'तिरसठ', 'चौंसठ', 'पैंसठ', 'छियासठ', 'सड़सठ', 'अड़सठ', 'उनहत्तर', 'सत्तर',
  'इकहत्तर', 'बहत्तर', 'तिहत्तर', 'चौहत्तर', 'पचहत्तर', 'छिहत्तर', 'सतहत्तर', 'अठहत्तर', 'उन्यासी', 'अस्सी',
  'इक्यासी', 'बयासी', 'तिरासी', 'चौरासी', 'पचासी', 'छियासी', 'सत्तासी', 'अट्ठासी', 'नवासी', 'नब्बे',
  'इक्यानवे', 'बानवे', 'तिरानवे', 'चौरानवे', 'पचानवे', 'छियानवे', 'सत्तानवे', 'अट्ठानवे', 'निन्यानवे', 'सौ',
];
const HINDI_NUMBER_SPELLINGS = {
  'छः': 6, 'छे': 6, 'पन्द्रह': 15, 'अठाईस': 28, 'इकत्तीस': 31, 'उन्तालीस': 39, 'चौवालीस': 44, 'इकावन': 51,
  'तिरेपन': 53, 'चव्वन': 54, 'अठावन': 58, 'सरसठ': 67, 'उनासी': 79, 'अठासी': 88, 'इक्यानबे': 91, 'बानबे': 92,
  'तिरानबे': 93, 'चौरानबे': 94, 'पचानबे': 95, 'पंचानवे': 95, 'छियानबे': 96, 'सत्तानबे': 97, 'अट्ठानबे': 98,
  'निन्यानबे': 99,
};
export const HINDI_NUMBERS = new Map([
  ...HINDI_NUMBER_WORDS.map((word, i) => [normalize(word), i + 1]),
  ...Object.entries(HINDI_NUMBER_SPELLINGS).map(([word, n]) => [normalize(word), n]),
]);

export const WEEKDAY_WORDS = createMatcher({
  0: ['sunday', 'ravivar', 'raviwar', 'itvar', 'itwar', 'रविवार', 'इतवार', 'ஞாயிறு*', 'ஞாயிற்று*', 'রবিবার',
    'ఆదివారం', 'ಭಾನುವಾರ', 'ഞായർ*', 'ഞായറാഴ്ച', 'रविवारी', 'રવિવાર*', 'ਐਤਵਾਰ', 'اتوار', 'ରବିବାର'],
  1: ['monday', 'somvar', 'somwar', 'सोमवार', 'திங்கள்*', 'সোমবার', 'సోమవారం', 'ಸೋಮವಾರ', 'തിങ്കൾ*', 'सोमवारी',
    'સોમવાર*', 'ਸੋਮਵਾਰ', 'پیر', 'ସୋମବାର'],
  2: ['tuesday', 'mangalvar', 'mangalwar', 'मंगलवार', 'செவ்வாய்*', 'মঙ্গলবার', 'మంగళవారం', 'ಮಂಗಳವಾರ', 'ചൊവ്വ*',
    'मंगळवार*', 'મંગળવાર*', 'ਮੰਗਲਵਾਰ', 'منگل', 'ମଙ୍ଗଳବାର'],
  3: ['wednesday', 'budhvar', 'budhwar', 'बुधवार', 'बुद्धवार', 'बुदवार', 'बुद्वार', 'புதன்*', 'বুধবার', 'బుధవారం', 'ಬುಧವಾರ', 'ബുധൻ*', 'ബുധനാഴ്ച',
    'बुधवारी', 'બુધવાર*', 'ਬੁੱਧਵਾਰ', 'بدھ', 'ବୁଧବାର'],
  4: ['thursday', 'guruvar', 'guruwar', 'brihaspativar', 'veervar', 'virwar', 'गुरुवार', 'बृहस्पतिवार', 'वीरवार',
    'வியாழன்*', 'வியாழக்கிழமை', 'বৃহস্পতিবার', 'గురువారం', 'ಗುರುವಾರ', 'വ്യാഴ*', 'गुरुवारी', 'ગુરુવાર*', 'ਵੀਰਵਾਰ',
    'جمعرات', 'ଗୁରୁବାର'],
  5: ['friday', 'shukravar', 'shukrawar', 'शुक्रवार', 'வெள்ளி*', 'শুক্রবার', 'శుక్రవారం', 'ಶುಕ್ರವಾರ', 'വെള്ളി*',
    'शुक्रवारी', 'શુક્રવાર*', 'ਸ਼ੁੱਕਰਵਾਰ', 'جمعہ', 'ଶୁକ୍ରବାର'],
  6: ['saturday', 'shanivar', 'shaniwar', 'शनिवार', 'சனி*', 'শনিবার', 'శనివారం', 'ಶನಿವಾರ', 'ശനി*', 'शनिवारी',
    'શનિવાર*', 'ਸ਼ਨੀਵਾਰ', 'ہفتہ', 'سنیچر', 'ଶନିବାର'],
});

export const MONTH_WORDS = createMatcher({
  1: ['january', 'jan', 'जनवरी'],
  2: ['february', 'feb', 'फरवरी'],
  3: ['march', 'mar', 'मार्च'],
  4: ['april', 'apr', 'अप्रैल'],
  5: ['may', 'मई'],
  6: ['june', 'jun', 'जून'],
  7: ['july', 'jul', 'जुलाई'],
  8: ['august', 'aug', 'अगस्त'],
  9: ['september', 'sep', 'sept', 'सितंबर', 'सितम्बर'],
  10: ['october', 'oct', 'अक्टूबर', 'अक्तूबर'],
  11: ['november', 'nov', 'नवंबर', 'नवम्बर'],
  12: ['december', 'dec', 'दिसंबर', 'दिसम्बर'],
});

export const TARIKH_WORDS = createWordList(['tarikh', 'tareekh', 'tarik', 'date', 'तारीख', 'तिथि']);

// Language names, so "Tamil mein bolo" or "switch to Bengali" works.
export const LANGUAGE_NAMES = createMatcher({
  en: ['english', 'angrezi', 'angreji', 'अंग्रेजी', 'इंग्लिश', 'ஆங்கிலம்', 'ইংরেজি', 'ఇంగ్లీష్', 'ಇಂಗ್ಲಿಷ್',
    'ഇംഗ്ലീഷ്', 'इंग्रजी', 'અંગ્રેજી', 'ਅੰਗਰੇਜ਼ੀ', 'انگریزی'],
  hi: ['hindi', 'हिंदी', 'हिन्दी', 'ஹிந்தி', 'இந்தி', 'হিন্দি', 'హిందీ', 'ಹಿಂದಿ', 'ഹിന്ദി', 'હિન્દી', 'ਹਿੰਦੀ', 'ہندی'],
  bn: ['bengali', 'bangla', 'बंगाली', 'बांग्ला', 'বাংলা', 'பெங்காலி', 'బెంగాలీ'],
  te: ['telugu', 'तेलुगु', 'తెలుగు', 'தெலுங்கு'],
  mr: ['marathi', 'मराठी'],
  ta: ['tamil', 'तमिल', 'தமிழ்', 'தமிழில்', 'తమిళం', 'ತಮಿಳು', 'തമിഴ്'],
  ur: ['urdu', 'उर्दू', 'اردو'],
  gu: ['gujarati', 'गुजराती', 'ગુજરાતી'],
  kn: ['kannada', 'कन्नड', 'ಕನ್ನಡ', 'கன்னடம்'],
  or: ['odia', 'oriya', 'ओडिया', 'उडिया', 'ଓଡ଼ିଆ'],
  ml: ['malayalam', 'मलयालम', 'മലയാളം', 'மலையாளம்'],
  pa: ['punjabi', 'panjabi', 'पंजाबी', 'ਪੰਜਾਬੀ', 'پنجابی'],
  as: ['assamese', 'asamiya', 'असमिया', 'অসমীয়া'],
  mai: ['maithili', 'मैथिली'],
  sat: ['santali', 'संथाली', 'ᱥᱟᱱᱛᱟᱲᱤ'],
  ks: ['kashmiri', 'कश्मीरी', 'کٲشُر', 'کشمیری'],
  ne: ['nepali', 'नेपाली'],
  sd: ['sindhi', 'सिंधी', 'سنڌي', 'سندھی'],
  gom: ['konkani', 'कोंकणी'],
  doi: ['dogri', 'डोगरी'],
  mni: ['manipuri', 'meitei', 'मणिपुरी', 'মৈতৈলোন্'],
  brx: ['bodo', 'बोडो', 'बड़ो'],
  sa: ['sanskrit', 'संस्कृत*'],
});
