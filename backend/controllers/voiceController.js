import { API_KEY_NOT_SET, config } from '../config/env.js';
import { BUILT_IN_LANGUAGES } from '../data/languages.js';
import { handleCommand } from '../services/conversationService.js';
import { getAi } from '../services/voice/geminiService.js';
import { understand } from '../services/voice/intentService.js';
import { detectLanguage, getLanguage } from '../services/voice/languageService.js';
import { speechStatus, transcribe } from '../services/voice/speechToTextService.js';
import { getSarvam } from '../services/voice/sarvamService.js';
import { translateText } from '../services/voice/translationService.js';
import { serverVoiceNames, serverVoices, textToSpeech } from '../services/voice/ttsService.js';

// Which voice tools are in use right now.
export function status(_req, res) {
  const speech = speechStatus();
  const ai = getAi().status();
  res.json({
    // "whisper" = the server turns voice into text. "browser" = the browser's own listener is used.
    speechToText: speech.state === 'ready' ? 'whisper' : 'browser',
    speech,
    // Who reads replies aloud, best first, for example "bulbul+gemini+browser". The browser's voice is the last backup.
    textToSpeech: [...serverVoiceNames(), 'browser'].join('+'),
    // The server voice for each language, for example { ta: 'bulbul', as: 'gemini' }. Missing = browser voice.
    serverVoices: serverVoices(),
    bulbul: getSarvam().status(),
    // "ai" = replies are written in every language; "built_in" = English and Hindi only.
    translation: ai.enabled ? 'ai' : 'built_in',
    understanding: ai.enabled ? 'ai+rules' : 'rules',
    ai,
    builtInLanguages: BUILT_IN_LANGUAGES,
    // Names of the keys that are empty, for example ['SARVAM_API_KEY']. While any is listed,
    // every voice answer is "API key not set".
    missingApiKeys: config.missingApiKeys,
  });
}

// Debug helper: what did the word rules understand from this sentence? Changes nothing.
export function understandText(req, res) {
  const { text, screen } = req.valid.body;
  res.json(understand(text, { screen, state: {} }));
}

// The main voice endpoint: understand, act and reply in one step.
export async function command(req, res) {
  res.json(await handleCommand(req.valid.body));
}

// Turns a reply into speech: translated into `language` if asked, and as audio when the server has a voice.
// Without a server voice (audio: null), the website reads the text with the browser's own voice.
// While a key is empty, the answer is "API key not set" instead of a backup voice or an untranslated text.
export async function respond(req, res) {
  const { text, language, translate, speak } = req.valid.body;
  if (config.missingApiKeys.length && (speak || (translate && language !== 'en'))) {
    return res.json({
      text: API_KEY_NOT_SET,
      language: 'en',
      translated: false,
      bcp47: 'en-IN',
      audio: null,
      mimeType: null,
      voice: 'browser',
      useBrowserVoice: true,
      apiKeyNotSet: true,
      missingApiKeys: config.missingApiKeys,
    });
  }
  let reply = { text, language, translated: false };
  if (translate && language !== 'en') {
    const translated = await translateText(text, language);
    reply = translated
      ? { text: translated, language, translated: true }
      : { text, language: detectLanguage(text) ?? 'en', translated: false };
  }
  const clip = speak ? await textToSpeech(reply.text, reply.language) : null;
  res.json({
    ...reply,
    bcp47: getLanguage(reply.language)?.bcp47 ?? 'en-IN',
    audio: clip?.audio ?? null,
    mimeType: clip?.mimeType ?? null,
    voice: clip?.provider ?? 'browser',
    useBrowserVoice: !clip,
  });
}

// Voice to text with Whisper. The recording is only used for this and is never saved.
export async function transcribeAudio(req, res) {
  const { audio, language } = req.valid.body;
  res.json(await transcribe({ audio: audio.replace(/\s/g, ''), language: language ?? null }));
}
