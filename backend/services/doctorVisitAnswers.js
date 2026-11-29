const GROUPS = [
  { id: 'medicines', words: /medicine|medication|tablet|capsule|dose|dosage|mg\b|dawai|dawa\b|दवा|दवाई|गोली|खुराक|मिलीग्राम/i },
  { id: 'instructions', words: /food|meal|morning|night|daily|avoid|खाना|खाने|सुबह|रात|रोज|परहेज|subah|raat|khana|roz/i },
  { id: 'tests', words: /test|scan|blood|x.?ray|जांच|जाँच|टेस्ट|खून|jaanch/i },
  { id: 'followUp', words: /follow.?up|return|come back|next visit|दोबारा|वापस|अगली|फिर.*आ|dobara|wapas/i },
];

const ALIASES = [
  ['stomach', 'abdominal', 'abdomen', 'belly', 'pet', 'पेट', 'diarrhea', 'diarrhoea', 'दस्त', 'loose motions'],
  ['test', 'tests', 'scan', 'जांच', 'जाँच', 'टेस्ट', 'jaanch'],
  ['followup', 'follow-up', 'return', 'dobara', 'wapas', 'दोबारा', 'वापस', 'अगली'],
  ['food', 'meal', 'khana', 'khane', 'खाना', 'खाने'],
];
const COMMON = new Set('i my me the a an is it this that what when did doctor said about have should to and of for in on do was hai h mera meri mujhe merko kya kitni kab ye yeh ne ke ki ka ko mein me kuch uske bare kaha batao please tell मुझे मेरी मेरा है डॉक्टर ने क्या कुछ बारे में की के का को ये'.split(' '));
const tokens = (text) => String(text).normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
const contains = (text, word) => ` ${tokens(text).join(' ')} `.includes(` ${tokens(word).join(' ')} `);

export const mentionedVisitMedicines = (visit, question) => (visit.medications ?? [])
  .filter((medicine) => contains(question, medicine.name));

export function visitSummary(segments) {
  return GROUPS.map(({ id, words }) => ({
    id,
    passages: segments.filter((segment) => words.test(segment.text)).map((segment) => segment.id),
  })).filter((group) => group.passages.length);
}

const MESSAGE = {
  en: {
    incomplete: 'This recording is incomplete or its transcript is not ready. Listen to the recording and confirm instructions with the doctor.',
    medical: 'This visit memory cannot diagnose a new problem or change treatment. Ask your doctor about new symptoms or changes to medicines.',
    unchecked: 'Medicine instructions have not been checked. Listen to the original recording and confirm the medicine, dose and timing with your doctor or pharmacist.',
    which: 'Please name the medicine. I will not choose a medicine or dose for you.',
    missingMedicine: 'There are no checked instructions for that medicine in this visit. Please confirm with your doctor or pharmacist.',
    missing: 'I could not find a clear matching passage in this visit. This does not mean the doctor ruled the problem out. Please confirm with the doctor.',
    quote: 'These are matching words from the unverified transcript, not new medical advice:',
    checked: 'Instructions marked as checked on this device (not independently verified by the app):',
    report: 'You said you took a medicine. Instructions marked as checked:',
    reportCheck: 'Compare the amount and scheduled day with these instructions. This is not approval of the dose.',
  },
  hi: {
    incomplete: 'यह रिकॉर्डिंग अधूरी है या उसका ट्रांसक्रिप्ट तैयार नहीं है। रिकॉर्डिंग सुनें और डॉक्टर से निर्देश पक्के करें।',
    medical: 'यह सुविधा नई बीमारी पहचानने या इलाज बदलने के लिए नहीं है। नए लक्षण या दवा में बदलाव के लिए डॉक्टर से पूछें।',
    unchecked: 'दवा के निर्देश अभी जाँचे नहीं गए हैं। मूल रिकॉर्डिंग सुनें और डॉक्टर या फार्मासिस्ट से दवा, खुराक और समय पक्के करें।',
    which: 'कृपया दवा का नाम बताएं। मैं आपके लिए दवा या खुराक नहीं चुनूँगा।',
    missingMedicine: 'इस विज़िट में उस दवा के जाँचे हुए निर्देश नहीं मिले। डॉक्टर या फार्मासिस्ट से पक्का करें।',
    missing: 'इस विज़िट में साफ़ मेल खाता हिस्सा नहीं मिला। इसका मतलब यह नहीं कि डॉक्टर ने समस्या को नकार दिया था। डॉक्टर से पक्का करें।',
    quote: 'ये बिना जाँचे ट्रांसक्रिप्ट के मिलते-जुलते शब्द हैं, नई चिकित्सा सलाह नहीं:',
    checked: 'इस डिवाइस पर जाँचे हुए चिह्नित निर्देश (ऐप ने अलग से सत्यापन नहीं किया है):',
    report: 'आपने दवा लेने की बात बताई। पक्के चिह्नित निर्देश:',
    reportCheck: 'आज का दिन और ली हुई मात्रा इनसे मिलाएं। यह खुराक की मंज़ूरी नहीं है।',
  },
};

export function answerVisitQuestion(visit, question, language = 'en') {
  const m = MESSAGE[language] ?? MESSAGE.en;
  const reply = (status, text, passages = [], medication = null) => ({ status, text, passages, medication, language });
  if (visit.interrupted || visit.status !== 'ready') return reply('incomplete', m.incomplete);
  if (/diagnos|prescrib|can i|should i|increase|decrease|double|stop taking|replace|instead|side effect|नई दवा|बढ़ा|बढा|कम कर|बंद कर|ले सकता|ले सकती|ले लूं|ले लूँ|बदल|badha|band kar|le sakta|le sakti/i.test(question)) {
    return reply('medical_advice', m.medical);
  }
  const medicationQuestion = /dose|dosage|medicine|medication|tablet|capsule|pill|dawai|dawa\b|khurak|दवा|दवाई|गोली|खुराक|लेनी|लेना|leni|lena|when.*take|how.*take/i.test(question);
  const knownMedicines = visit.medications ?? [];
  const named = mentionedVisitMedicines(visit, question);
  if (medicationQuestion || named.length) {
    if (!knownMedicines.length) return reply('unverified_medication', m.unchecked);
    const meaningful = tokens(question).filter((word) => !COMMON.has(word));
    const generic = meaningful.every((word) => /^(dose|dosage|medicine|medication|tablet|capsule|pill|dawai|dawa|khurak|kitna|kitni|leni|lena|chahiye|take|how|much|दवा|दवाई|गोली|खुराक|कितनी|कितना|लेनी|लेना|चाहिए)$/.test(word));
    const medicine = named.length === 1 ? named[0] : generic && knownMedicines.length === 1 ? knownMedicines[0] : null;
    if (!medicine) return reply(named.length > 1 || generic ? 'which_medicine' : 'medicine_not_found', named.length > 1 || generic ? m.which : m.missingMedicine);
    return reply('checked_medication', `${m.checked}\n${medicine.name}: ${medicine.instructions}`, [], medicine);
  }
  const wanted = new Set(tokens(question).filter((word) => !COMMON.has(word) && word.length > 1));
  for (const aliases of ALIASES) {
    if (aliases.some((word) => contains(question, word))) {
      for (const word of aliases) for (const token of tokens(word)) wanted.add(token);
    }
  }
  const matches = visit.segments.map((segment) => ({
    ...segment,
    score: [...wanted].filter((word) => tokens(segment.text).includes(word)).length,
  })).filter((segment) => segment.score > 0).sort((a, b) => b.score - a.score).slice(0, 3)
    .map(({ score: _score, ...segment }) => segment);
  if (!matches.length) return reply('not_found', m.missing);
  return reply('passages', `${m.quote}\n${matches.map((segment) => segment.text).join('\n')}`, matches);
}

export function answerVisitMedicationReport(visit, medicineName, language = 'en') {
  const answer = answerVisitQuestion(visit, medicineName ? `${medicineName} dose` : 'dose', language);
  if (answer.status !== 'checked_medication' || !medicineName) return answer;
  const m = MESSAGE[language] ?? MESSAGE.en;
  return {
    ...answer, status: 'medication_context', contextual: true,
    text: `${m.report}\n${answer.medication.name}: ${answer.medication.instructions}\n${m.reportCheck}`,
  };
}
