// Everything the assistant says, in English and Hindi.
// Other languages get the Hindi text (if written in the same letters as Hindi) or the English text.
// A reply is a list of parts: [{ key: 'found_near_place', params: { hospitals: 3, place } }].
import { formatDate, formatTime, WEEKDAYS } from '../../utils/time.js';
import { roundKm } from '../../utils/text.js';
import { LANGUAGES } from '../../data/languages.js';
import { specialtyName } from '../specialtyService.js';

export const FALLBACK_TEXT = "I couldn't understand that. Would you like to repeat or type your request?";

const T = {
  fallback: {
    en: FALLBACK_TEXT,
    hi: 'माफ़ कीजिए, यह समझ नहीं आया। क्या आप दोबारा बोलेंगे या लिखकर बताएंगे?',
  },
  emergency: {
    en: 'This sounds like an emergency. Please call 108 for an ambulance right now, or 112 for any emergency.',
    hi: 'यह आपात स्थिति लगती है। अभी 108 पर फोन करके एम्बुलेंस बुलाएं, या किसी भी आपात स्थिति में 112 पर फोन करें।',
  },
  stopped: { en: 'Okay.', hi: 'ठीक है।' },
  ok: { en: 'Okay.', hi: 'ठीक है।' },
  say: { en: '{text}', hi: '{text}' },
  nothing_to_repeat: { en: 'There is nothing to repeat yet.', hi: 'अभी दोहराने के लिए कुछ नहीं है।' },
  ask_location: {
    en: 'Which area or city are you in? You can say an area like Jayanagar, a PIN code, or "near me".',
    hi: 'आप किस इलाके या शहर में हैं? जयनगर जैसा इलाका, पिन कोड, या "मेरे पास" बोलें।',
  },
  ask_location_specialty: {
    en: 'I will look for a government hospital with the {specialty} department. Which area or city are you in? You can say an area like Jayanagar, a PIN code, or "near me".',
    hi: '{specialty} विभाग वाला सरकारी अस्पताल ढूंढते हैं। आप किस इलाके या शहर में हैं? जयनगर जैसा इलाका, पिन कोड, या "मेरे पास" बोलें।',
  },
  ask_location_consent: {
    en: "May I use your phone's location to find hospitals near you? Please say yes or no.",
    hi: 'क्या पास के अस्पताल ढूंढने के लिए आपके फोन की लोकेशन ली जाए? कृपया हां या नहीं बोलें।',
  },
  getting_location: { en: 'Thank you. Finding your location now.', hi: 'धन्यवाद। आपकी लोकेशन ली जा रही है।' },
  location_denied: {
    en: 'No problem. Please tell me your area name, city, or PIN code.',
    hi: 'कोई बात नहीं। कृपया अपने इलाके का नाम, शहर या पिन कोड बताइए।',
  },
  location_saved: { en: 'Thank you, I have your location.', hi: 'धन्यवाद, आपकी लोकेशन मिल गई है।' },
  place_not_found: {
    en: 'Sorry, I could not find the place "{text}". Please say a nearby area, city, or PIN code.',
    hi: 'माफ़ कीजिए, "{text}" जगह नहीं मिली। कृपया पास का कोई इलाका, शहर या पिन कोड बताइए।',
  },
  specialty_guess: {
    en: 'For this problem I will look for the {specialty} department. The doctor there can guide you.',
    hi: 'इस तकलीफ के लिए {specialty} विभाग देखा जा रहा है। वहां के डॉक्टर सही सलाह देंगे।',
  },
  caution: { en: '{text}', hi: '{text}' },
  found_near_place: { en: 'I found {hospitals} near {place}.', hi: '{place} के पास {hospitals} मिले।' },
  found_near_you: { en: 'I found {hospitals} near you.', hi: 'आपके पास {hospitals} मिले।' },
  found: { en: 'I found {hospitals}.', hi: '{hospitals} मिले।' },
  widened: {
    en: 'There was nothing very close, so I also looked a little farther away.',
    hi: 'बहुत पास कुछ नहीं मिला, इसलिए थोड़ा दूर तक भी देखा।',
  },
  with_specialty: { en: 'All of them have the {specialty} department.', hi: 'इन सभी में {specialty} विभाग है।' },
  nearest_is: { en: 'The nearest is {hospital}, about {km} away.', hi: 'सबसे पास {hospital} है, लगभग {km} दूर।' },
  first_is: { en: 'The first one is {hospital}.', hi: 'पहला अस्पताल {hospital} है।' },
  first_is_km: { en: 'The first one is {hospital}, about {km} away.', hi: 'पहला अस्पताल {hospital} है, लगभग {km} दूर।' },
  opd_open: {
    en: 'The {specialty} OPD is open today until {to}. Registration closes at {regTime}.',
    hi: '{specialty} ओपीडी आज {to} तक खुली है। पंजीकरण {regTime} तक होता है।',
  },
  opd_opens_later: { en: 'The {specialty} OPD opens today at {from}.', hi: '{specialty} ओपीडी आज {from} खुलेगी।' },
  opd_closed_today: {
    en: 'The {specialty} OPD has closed for today. It opens next on {date} at {from}.',
    hi: '{specialty} ओपीडी आज के लिए बंद हो चुकी है। अगली बार {date} को {from} खुलेगी।',
  },
  opd_not_today: {
    en: 'There is no {specialty} OPD today. It opens next on {date} at {from}.',
    hi: 'आज {specialty} ओपीडी नहीं है। अगली बार {date} को {from} खुलेगी।',
  },
  opd_no_opd: { en: 'This hospital has no {specialty} OPD.', hi: 'इस अस्पताल में {specialty} ओपीडी नहीं है।' },
  opd_days: { en: 'It runs on {days}, from {from} to {to}.', hi: 'यह {days} को {from} से {to} तक चलती है।' },
  pick_prompt: {
    en: 'Say "open the first one" to see details, or "book the first one" to book an appointment.',
    hi: 'जानकारी के लिए "पहला खोलो" बोलें, या अपॉइंटमेंट के लिए "पहला बुक करो" बोलें।',
  },
  // Real hospitals (from OpenStreetMap, a public map).
  real_pick_prompt: {
    en: 'These are real hospitals from a public map. Say "open the first one" to see its details and phone number.',
    hi: 'ये एक सार्वजनिक नक्शे से लिए गए असली अस्पताल हैं। जानकारी और फ़ोन नंबर के लिए "पहला खोलो" बोलें।',
  },
  real_all_list_specialty: {
    en: 'All of them list the {specialty} department.',
    hi: 'इन सभी में {specialty} विभाग लिखा है।',
  },
  real_some_list_specialty: {
    en: 'The {specialty} department is listed for {count} of them. For the others, please call and check.',
    hi: 'इनमें से {count} में {specialty} विभाग लिखा है। बाकी के लिए फ़ोन करके पूछ लें।',
  },
  real_specialty_not_listed: {
    en: 'The map does not say which of them have the {specialty} department, so please call and check before you go.',
    hi: 'नक्शे में यह नहीं लिखा कि इनमें से किसमें {specialty} विभाग है, इसलिए जाने से पहले फ़ोन करके पूछ लें।',
  },
  real_data_loading: {
    en: 'Real hospital details for this area are still loading, so for now these are sample hospitals. Please ask again in a minute.',
    hi: 'इस इलाके के असली अस्पतालों की जानकारी अभी आ रही है, इसलिए अभी ये सैंपल अस्पताल हैं। कृपया एक मिनट बाद फिर पूछें।',
  },
  real_data_still_loading: {
    en: 'Real hospital details for this area are still loading. Please ask again in a minute.',
    hi: 'इस इलाके के असली अस्पतालों की जानकारी अभी आ रही है। कृपया एक मिनट बाद फिर पूछें।',
  },
  real_data_unavailable: {
    en: 'I could not get real hospital details right now, so these are sample hospitals.',
    hi: 'अभी असली अस्पतालों की जानकारी नहीं मिल पाई, इसलिए ये सैंपल अस्पताल हैं।',
  },
  real_data_none: {
    en: 'I could not find real government hospitals close by, so these are sample hospitals.',
    hi: 'पास में असली सरकारी अस्पताल नहीं मिले, इसलिए ये सैंपल अस्पताल हैं।',
  },
  real_opd_unknown: {
    en: 'I do not have the OPD timings for this hospital.',
    hi: 'इस अस्पताल की ओपीडी का समय मेरे पास नहीं है।',
  },
  call_before: {
    en: 'Please call {phone} to check before you go.',
    hi: 'जाने से पहले {phone} पर फ़ोन करके पूछ लें।',
  },
  call_phone: { en: 'You can call them on {phone}.', hi: 'आप उन्हें {phone} पर फ़ोन कर सकते हैं।' },
  no_phone_listed: {
    en: 'No phone number is listed, so please ask at the registration counter.',
    hi: 'इसका फ़ोन नंबर नहीं लिखा है, इसलिए पंजीकरण काउंटर पर पूछें।',
  },
  real_cannot_book: {
    en: 'This app cannot book this hospital.',
    hi: 'यह ऐप इस अस्पताल में बुकिंग नहीं कर सकता।',
  },
  booking_not_available: {
    en: 'I cannot book {hospital} from this app, because the app is not connected to this hospital.',
    hi: 'मैं इस ऐप से {hospital} में बुकिंग नहीं कर सकता, क्योंकि यह ऐप उस अस्पताल से जुड़ा नहीं है।',
  },
  booking_real_ways: {
    en: 'For an appointment, go to its registration counter, or see if it is on ors.gov.in.',
    hi: 'अपॉइंटमेंट के लिए इसके पंजीकरण काउंटर पर जाएं, या देखें कि यह ors.gov.in पर है या नहीं।',
  },
  no_results: {
    en: 'Sorry, I could not find a government hospital there. Please try another area.',
    hi: 'माफ़ कीजिए, वहां कोई सरकारी अस्पताल नहीं मिला। कृपया कोई दूसरा इलाका बताइए।',
  },
  no_results_specialty: {
    en: 'Sorry, I could not find a government hospital with the {specialty} department there. Please try another area.',
    hi: 'माफ़ कीजिए, वहां {specialty} विभाग वाला सरकारी अस्पताल नहीं मिला। कृपया कोई दूसरा इलाका बताइए।',
  },
  sample_cities: {
    en: 'This demo has sample hospitals in {text}.',
    hi: 'इस डेमो में {text} के सैंपल अस्पताल हैं।',
  },
  no_such_result: {
    en: 'There are only {count} hospitals in the list. Please say a number from 1 to {count}.',
    hi: 'सूची में सिर्फ {count} अस्पताल हैं। कृपया 1 से {count} तक कोई नंबर बोलें।',
  },
  no_list: {
    en: 'There is no list yet. Tell me which hospital or department you need.',
    hi: 'अभी कोई सूची नहीं है। बताइए आपको कौन सा अस्पताल या विभाग चाहिए।',
  },
  opening_hospital: { en: 'Opening {hospital}.', hi: '{hospital} खोला जा रहा है।' },
  after_open_prompt: {
    en: 'You can ask "OPD timings" or say "book appointment".',
    hi: 'आप "ओपीडी का समय" पूछ सकते हैं या "अपॉइंटमेंट बुक करो" बोल सकते हैं।',
  },
  which_hospital_opd: {
    en: 'Which hospital? Please search for a hospital first, or open one from the list.',
    hi: 'कौन सा अस्पताल? पहले अस्पताल खोजें, या सूची से कोई अस्पताल खोलें।',
  },
  which_hospital_book: {
    en: 'First, let us find a hospital. Which department do you need, and in which area?',
    hi: 'पहले अस्पताल ढूंढते हैं। आपको कौन सा विभाग चाहिए, और किस इलाके में?',
  },
  start_booking: { en: 'Let us book an appointment at {hospital}.', hi: '{hospital} में अपॉइंटमेंट बुक करते हैं।' },
  start_booking_specialty: {
    en: 'Let us book an appointment in the {specialty} department at {hospital}.',
    hi: '{hospital} में {specialty} का अपॉइंटमेंट बुक करते हैं।',
  },
  no_department: {
    en: 'This hospital has no {specialty} department. Please choose another department.',
    hi: 'इस अस्पताल में {specialty} विभाग नहीं है। कृपया कोई दूसरा विभाग चुनें।',
  },
  ask_department: { en: 'Which department do you need?', hi: 'आपको कौन सा विभाग चाहिए?' },
  ask_date: {
    en: 'Which day would you like? You can say today, tomorrow, or a day like Thursday.',
    hi: 'आप किस दिन आना चाहेंगे? आज, कल, या गुरुवार जैसा कोई दिन बोलें।',
  },
  ask_time: { en: 'What time? For example, say 10 AM.', hi: 'किस समय? जैसे "सुबह 10 बजे" बोलें।' },
  ask_details: {
    en: "Please tell me the patient's name, age, and mobile number.",
    hi: 'कृपया मरीज़ का नाम, उम्र और मोबाइल नंबर बताइए।',
  },
  ask_missing: { en: 'Please also tell me the {fields}.', hi: 'कृपया {fields} भी बताइए।' },
  got_date: { en: 'Okay, {date}.', hi: 'ठीक है, {date}।' },
  got_time: { en: 'Okay, {time}.', hi: 'ठीक है, {time}।' },
  got_date_time: { en: 'Okay, {date} at {time}.', hi: 'ठीक है, {date} को {time}।' },
  noted: { en: 'Thank you, noted.', hi: 'धन्यवाद, लिख लिया गया है।' },
  past_date: { en: 'That day has already passed.', hi: 'वह दिन बीत चुका है।' },
  out_of_window: {
    en: 'Bookings are open only for the next 14 days.',
    hi: 'बुकिंग सिर्फ अगले 14 दिनों के लिए खुली है।',
  },
  no_such_option: {
    en: 'There are only {count} choices. Please say a number from 1 to {count}.',
    hi: 'सिर्फ {count} विकल्प हैं। कृपया 1 से {count} तक कोई नंबर बोलें।',
  },
  no_opd_on_date: { en: 'There is no {specialty} OPD on {date}.', hi: '{date} को {specialty} ओपीडी नहीं है।' },
  next_dates: { en: 'It is available on {dates}.', hi: 'यह {dates} को उपलब्ध है।' },
  slot_unavailable: { en: '{time} is not available.', hi: '{time} उपलब्ध नहीं है।' },
  free_times: { en: 'You can choose {times}.', hi: 'आप {times} चुन सकते हैं।' },
  no_free_times: { en: 'No time is free on that day. Please choose another day.', hi: 'उस दिन कोई समय खाली नहीं है। कृपया दूसरा दिन चुनें।' },
  review: {
    en: 'Please check: {specialty} at {hospital}, on {date} at {time}, for {name}, age {age}.',
    hi: 'कृपया जांच लें: {hospital} में {specialty}, {date} को {time}, {name} के लिए, उम्र {age}।',
  },
  confirm_question: { en: 'Shall I confirm this booking? Please say yes or no.', hi: 'क्या यह बुकिंग पक्की कर दी जाए? कृपया हां या नहीं बोलें।' },
  booking_now: { en: 'Booking your appointment now.', hi: 'आपका अपॉइंटमेंट बुक किया जा रहा है।' },
  booked: {
    en: 'Your demo appointment is saved: {specialty} at {hospital}, on {date} at {time}. Your reference number is {ref}.',
    hi: 'आपका डेमो अपॉइंटमेंट सेव हो गया: {hospital} में {specialty}, {date} को {time}। आपका रेफरेंस नंबर {ref} है।',
  },
  not_sent_to_hospital: {
    en: 'This is only a demo, so the hospital has not received it. For a real appointment, please call the hospital or go to its registration counter.',
    hi: 'यह सिर्फ डेमो है, इसलिए अस्पताल को यह बुकिंग नहीं मिली है। असली अपॉइंटमेंट के लिए अस्पताल को फ़ोन करें या उसके पंजीकरण काउंटर पर जाएं।',
  },
  before_visit: { en: 'Before you go:', hi: 'जाने से पहले:' },
  which_one: {
    en: 'Which hospital? Say a number, like "the first one".',
    hi: 'कौन सा अस्पताल? कोई नंबर बोलें, जैसे "पहला वाला"।',
  },
  booking_cancelled: {
    en: 'Okay, it is not booked. You can change the details.',
    hi: 'ठीक है, बुकिंग नहीं की गई। आप जानकारी बदल सकते हैं।',
  },
  appointments_count: { en: 'You have {count} upcoming appointments.', hi: 'आपके {count} आने वाले अपॉइंटमेंट हैं।' },
  appointments_one: { en: 'You have 1 upcoming appointment.', hi: 'आपका 1 आने वाला अपॉइंटमेंट है।' },
  appointments_none: { en: 'You have no upcoming appointments.', hi: 'आपका कोई आने वाला अपॉइंटमेंट नहीं है।' },
  cancel_none: {
    en: 'You have no upcoming appointments to cancel.',
    hi: 'रद्द करने के लिए आपका कोई आने वाला अपॉइंटमेंट नहीं है।',
  },
  cancel_none_on_date: { en: 'You have no appointment on {date}.', hi: '{date} को आपका कोई अपॉइंटमेंट नहीं है।' },
  cancel_count_on_date: { en: 'You have {count} appointments on {date}.', hi: '{date} को आपके {count} अपॉइंटमेंट हैं।' },
  cancel_item: { en: '{n}: {specialty} at {hospital}, {date} at {time}.', hi: '{n}: {hospital} में {specialty}, {date} को {time}।' },
  cancel_which_prompt: {
    en: 'Which one do you want to cancel? Say a number, like "the first one".',
    hi: 'आप कौन सा रद्द करना चाहते हैं? कोई नंबर बोलें, जैसे "पहला वाला"।',
  },
  cancel_check: {
    en: 'Do you want to cancel your demo appointment for {specialty} at {hospital}, on {date} at {time}? Please say yes or no.',
    hi: 'क्या {hospital} में {specialty} का आपका डेमो अपॉइंटमेंट, {date} को {time}, रद्द कर दें? कृपया हां या नहीं बोलें।',
  },
  cancel_done: {
    en: 'Your demo appointment for {specialty} at {hospital} on {date} is cancelled.',
    hi: '{date} को {hospital} में {specialty} का आपका डेमो अपॉइंटमेंट रद्द कर दिया गया है।',
  },
  cancel_kept: { en: 'Okay, nothing is cancelled.', hi: 'ठीक है, कुछ भी रद्द नहीं किया गया।' },
  cancel_failed: {
    en: 'Sorry, this appointment could not be cancelled. It may already be cancelled, or its time has passed.',
    hi: 'माफ़ कीजिए, यह अपॉइंटमेंट रद्द नहीं हो सका। हो सकता है यह पहले ही रद्द हो चुका हो, या इसका समय निकल चुका हो।',
  },
  guidance_intro: { en: 'Here are some tips for your hospital visit.', hi: 'अस्पताल जाने के लिए कुछ सुझाव।' },
  lang_changed: { en: 'Okay, we will talk in {language} now.', hi: 'ठीक है, अब बातचीत {language} में होगी।' },
  choose_language: { en: 'Please choose your language.', hi: 'कृपया अपनी भाषा चुनें।' },
  going_home: { en: 'Going to the home screen.', hi: 'होम स्क्रीन पर जा रहे हैं।' },
  going_back: { en: 'Going back.', hi: 'पीछे जा रहे हैं।' },
  help: {
    en: 'You can say: "find a heart hospital in Jayanagar", "OPD timings", "book appointment", "my appointments", "cancel my appointment", or "what should I carry". For an emergency, say "emergency".',
    hi: 'आप बोल सकते हैं: "जयनगर में दिल का अस्पताल", "ओपीडी का समय", "अपॉइंटमेंट बुक करो", "मेरे अपॉइंटमेंट", "मेरा अपॉइंटमेंट रद्द करो", या "क्या ले जाना है"। आपात स्थिति में "इमरजेंसी" बोलें।',
  },
};

const FIELD_NAMES = {
  en: { name: 'name', age: 'age', phone: 'mobile number', date: 'day', time: 'time' },
  hi: { name: 'नाम', age: 'उम्र', phone: 'मोबाइल नंबर', date: 'दिन', time: 'समय' },
};

const joinList = (items, lang) => {
  const and = lang === 'hi' ? 'और' : 'and';
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} ${and} ${items.at(-1)}`;
};

const pick = (value, lang) => (value && typeof value === 'object' ? value[lang] ?? value.en : value);

const FORMATTERS = {
  specialty: (id, lang) => specialtyName(id, lang),
  hospital: (h, lang) => (lang === 'hi' && (h?.names?.hi ?? h?.names?.get?.('hi'))) || h?.name || '',
  place: (p, lang) => (typeof p === 'string' ? p : (lang === 'hi' && p?.names?.hi) || p?.name || ''),
  date: (d, lang) => formatDate(d, lang),
  time: (t, lang) => formatTime(t, lang),
  from: (t, lang) => formatTime(t, lang),
  to: (t, lang) => formatTime(t, lang),
  regTime: (t, lang) => formatTime(t, lang),
  km: (km, lang) => `${roundKm(km)} ${lang === 'hi' ? 'किलोमीटर' : 'km'}`,
  hospitals: (n, lang) => (lang === 'hi' ? `${n} सरकारी अस्पताल` : `${n} government hospital${n === 1 ? '' : 's'}`),
  days: (days, lang) => joinList(days.map((d) => WEEKDAYS[lang][d]), lang),
  dates: (dates, lang) => joinList(dates.map((d) => formatDate(d, lang)), lang),
  times: (times, lang) => joinList(times.map((t) => formatTime(t, lang)), lang),
  fields: (fields, lang) => joinList(fields.map((f) => FIELD_NAMES[lang][f] ?? f), lang),
  language: (code) => LANGUAGES.find((l) => l.code === code)?.nativeName ?? code,
  text: (value, lang) => pick(value, lang),
};

export const hasTemplate = (key) => Boolean(T[key]);

export function renderPart({ key, params = {} }, lang = 'en') {
  const l = lang === 'hi' ? 'hi' : 'en';
  const template = T[key]?.[l] ?? T.fallback[l];
  return template.replace(/\{(\w+)\}/g, (_, name) => {
    const value = params[name];
    if (value === undefined || value === null) return '';
    const format = FORMATTERS[name];
    return String(format ? format(value, l) : value);
  });
}

export const renderParts = (parts, lang = 'en') =>
  parts.map((part) => renderPart(part, lang)).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
