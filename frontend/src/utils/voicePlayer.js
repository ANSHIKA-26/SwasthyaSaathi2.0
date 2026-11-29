// Reads text aloud. Languages with a voice on our server (Bulbul or Gemini) get that natural voice.
// Other languages, and any time the server voice fails, use the browser's own voice.
import { api } from '../services/api.js';
import { encodeWav } from './audio.js';
import { speakInBrowser, stopBrowserSpeech } from './speech.js';

// The server reads up to 1000 letters at a time, so longer text is sent in parts.
const PART_SIZE = 900;
// If the server voice is not ready by then, the browser reads the text instead.
const WAIT_MS = 15000;
const SENTENCE = /[^.!?।॥۔؟]+[.!?।॥۔؟]*\s*/g;

let audio = null;
let speakNo = 0;
let endClip = null;
let stopWaiting = () => {};
let silence = null;

const player = () => (audio ??= new Audio());

// Cuts long text at the end of sentences (a very long sentence at spaces) into parts of up to `size` letters.
export function splitForVoice(text, size = PART_SIZE) {
  const parts = [];
  let current = '';
  const add = (piece) => {
    if (current.trim() && current.length + piece.length > size) {
      parts.push(current.trim());
      current = '';
    }
    current += piece;
  };
  for (const sentence of text.match(SENTENCE) ?? [text]) {
    if (sentence.length <= size) {
      add(sentence);
      continue;
    }
    for (const word of sentence.match(/\S+\s*/g) ?? []) {
      for (let i = 0; i < word.length; i += size) add(word.slice(i, i + size));
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function withTimeout(promise, ms) {
  let timer;
  const late = new Promise((resolve) => {
    timer = setTimeout(resolve, ms, null);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

// Plays one clip. Gives true when it played to the end, false when it could not play or was stopped.
function playClip(clip) {
  return new Promise((resolve) => {
    const element = player();
    const done = (played) => {
      if (endClip !== done) return;
      endClip = null;
      element.onended = null;
      element.onerror = null;
      resolve(played);
    };
    endClip = done;
    element.onended = () => done(true);
    element.onerror = () => done(false);
    element.src = `data:${clip.mimeType};base64,${clip.audio}`;
    element.play().catch(() => done(false));
  });
}

export function stopVoice() {
  speakNo += 1;
  stopWaiting();
  stopWaiting = () => {};
  stopBrowserSpeech();
  endClip?.(false);
  if (audio?.getAttribute('src')) {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }
}

// Reads `text` (written in `language`) aloud. `serverVoice`: ask our server for the voice (it has one for this
// language, or a key is empty there and it answers "API key not set").
// `onWaiting(true/false)` tells the screen while the server voice is being made.
export async function speakText(text, { language, bcp47 = 'en-IN', serverVoice = false, onWaiting = () => {} } = {}) {
  stopVoice();
  const clean = String(text ?? '').trim();
  if (!clean) return;
  if (!serverVoice || !language) {
    speakInBrowser(clean, bcp47);
    return;
  }

  const no = speakNo;
  const controller = new AbortController();
  stopWaiting = () => {
    controller.abort();
    onWaiting(false);
  };
  const parts = splitForVoice(clean);
  const loads = [];
  // Each part is asked for once. The next part is fetched while the current one plays.
  const load = (i) =>
    (loads[i] ??= withTimeout(api.voiceRespond({ text: parts[i], language }, { signal: controller.signal }), WAIT_MS).catch(
      () => null,
    ));

  for (let i = 0; i < parts.length; i += 1) {
    onWaiting(true);
    const clip = await load(i);
    if (no !== speakNo) return;
    onWaiting(false);
    if (i + 1 < parts.length) load(i + 1);
    const played = clip?.audio ? await playClip(clip) : false;
    if (no !== speakNo) return;
    if (!played) {
      // An empty key on the server: say its answer ("API key not set") instead of reading the text.
      speakInBrowser(clip?.apiKeyNotSet ? clip.text : parts.slice(i).join(' '), clip?.bcp47 ?? bcp47);
      break;
    }
  }
  if (no === speakNo) stopWaiting = () => {};
}

// iPhones only play sound that a tap started. Playing a very short silent clip on the first tap
// lets the replies that come later play too. Gives back a function that removes the listeners.
export function unlockAudioOnFirstTap() {
  if (typeof window === 'undefined') return () => {};
  const events = ['click', 'touchend', 'keydown'];
  const remove = () => events.forEach((name) => window.removeEventListener(name, unlock, true));
  function unlock() {
    remove();
    const element = player();
    if (element.getAttribute('src')) return;
    silence ??= URL.createObjectURL(new Blob([encodeWav(new Float32Array(400), 8000)], { type: 'audio/wav' }));
    element.src = silence;
    element.play().catch(() => {});
  }
  events.forEach((name) => window.addEventListener(name, unlock, true));
  return remove;
}
