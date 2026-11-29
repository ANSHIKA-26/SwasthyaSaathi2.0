// Reading text aloud with the voice built into the browser or phone (free, and works without a server voice).
const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;

export const canSpeak = () => Boolean(synth);

function findVoice(bcp47) {
  const voices = synth?.getVoices() ?? [];
  const want = bcp47.toLowerCase();
  const base = want.split('-')[0];
  const langOf = (voice) => voice.lang.toLowerCase().replace('_', '-');
  return voices.find((voice) => langOf(voice) === want) ?? voices.find((voice) => langOf(voice).split('-')[0] === base) ?? null;
}

export function speakInBrowser(text, bcp47) {
  if (!synth || !text) return;
  synth.cancel();
  const voice = findVoice(bcp47);
  // Sentence by sentence: some browsers stop reading long text half-way.
  const sentences = text.match(/[^.!?।]+[.!?।]*/g) ?? [text];
  for (const sentence of sentences) {
    if (!sentence.trim()) continue;
    const utterance = new SpeechSynthesisUtterance(sentence.trim());
    utterance.lang = bcp47;
    utterance.rate = 0.9;
    if (voice) utterance.voice = voice;
    synth.speak(utterance);
  }
}

export function stopBrowserSpeech() {
  synth?.cancel();
}
