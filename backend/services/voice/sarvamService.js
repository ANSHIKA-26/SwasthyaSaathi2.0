// Sarvam's Bulbul voice (bulbul:v4-flash), used only when SARVAM_API_KEY is set.
// It reads replies aloud in 11 languages with natural Indian voices.
// Only the reply text is sent to Sarvam. The key stays on the server, and the text is never written to the logs.
import { config } from '../../config/env.js';

// Our language code -> Sarvam's code. (Sarvam writes Odia as "od".)
export const BULBUL_LANGUAGES = Object.freeze({
  hi: 'hi-IN',
  en: 'en-IN',
  bn: 'bn-IN',
  gu: 'gu-IN',
  kn: 'kn-IN',
  ml: 'ml-IN',
  mr: 'mr-IN',
  or: 'od-IN',
  pa: 'pa-IN',
  ta: 'ta-IN',
  te: 'te-IN',
});

// A calm, clear voice for each language, from https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/voices
// Malayalam and Odia have no voices of their own yet: the language code makes a nearby language's voice speak them.
const SPEAKERS = Object.freeze({
  hi: 'ritu_hi_medical',
  en: 'ritu_en_medical',
  bn: 'roopa_bn_conversational',
  gu: 'pooja_gu_conversational',
  kn: 'chaitra_kn_conversation',
  ml: 'kavitha_te_conversation',
  mr: 'ishita_mr_conversational',
  or: 'roopa_bn_conversational',
  pa: 'harpreet_pa_narration',
  ta: 'vijay_ta_narration',
  te: 'kavitha_te_conversation',
});

const MAX_CHARS = 2500;
const SHORT_PAUSE_MS = 30_000;
const BUSY_PAUSE_MS = 60_000;
const LONG_PAUSE_MS = 10 * 60_000;

export class SarvamError extends Error {
  constructor(code, status = 0) {
    super(`Sarvam: ${code}${status ? ` (HTTP ${status})` : ''}`);
    this.name = 'SarvamError';
    this.code = code;
    this.status = status;
  }
}

function codeFor(status) {
  if (status === 401 || status === 403) return 'key_rejected';
  if (status === 402) return 'out_of_credit';
  if (status === 429) return 'too_many_requests';
  if (status >= 500) return 'busy';
  return 'bad_request';
}

// How long to stop asking Sarvam after a problem, so people don't wait for a voice that won't come.
function pauseFor(err, retryAfterSeconds) {
  if (err.code === 'key_rejected' || err.code === 'out_of_credit') return LONG_PAUSE_MS;
  if (err.code === 'too_many_requests') {
    return retryAfterSeconds > 0 ? Math.min(retryAfterSeconds * 1000, LONG_PAUSE_MS) : BUSY_PAUSE_MS;
  }
  if (['busy', 'offline', 'timeout'].includes(err.code)) return SHORT_PAUSE_MS;
  return 0;
}

export function createSarvamClient(settings = {}, { fetch: fetchFn = globalThis.fetch, now = Date.now, log = console } = {}) {
  const { apiKey, url, model, timeoutMs = 10_000 } = settings;
  const enabled = Boolean(settings.enabled && apiKey);
  const pace = Math.min(2, Math.max(0.5, Number(settings.pace) || 1));
  const gate = { pausedUntil: 0, problem: null };
  // Voices the model refused (for example after switching to an older model): use its default voice instead.
  const refusedSpeakers = new Set();

  const open = () => now() >= gate.pausedUntil;
  const speaks = (lang) => enabled && Boolean(BULBUL_LANGUAGES[lang]);

  function note(err) {
    const pauseMs = pauseFor(err, err.retryAfter);
    if (pauseMs) gate.pausedUntil = now() + pauseMs;
    if (err.code === 'bad_request') return;
    if (gate.problem !== err.code) {
      log.warn(`[voice] Sarvam Bulbul problem: ${err.code}${err.status ? ` (HTTP ${err.status})` : ''}. The next voice is used instead.`);
    }
    gate.problem = err.code;
  }

  async function post(body) {
    let response;
    let data = null;
    try {
      response = await fetchFn(`${url}/text-to-speech`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'api-subscription-key': apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      data = response.ok ? await response.json() : await response.json().catch(() => null);
    } catch (err) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') throw new SarvamError('timeout');
      if (err?.name === 'SyntaxError') throw new SarvamError('bad_answer');
      throw new SarvamError('offline');
    }
    if (!response.ok) {
      const error = new SarvamError(codeFor(response.status), response.status);
      error.detail = String(data?.error?.message ?? '').slice(0, 300);
      error.retryAfter = Number(response.headers?.get?.('retry-after')) || 0;
      throw error;
    }
    return data ?? {};
  }

  // Reads text aloud. Returns { audio: base64 MP3, mimeType }.
  async function speak({ text, lang }) {
    if (!enabled) throw new SarvamError('off');
    if (!BULBUL_LANGUAGES[lang]) throw new SarvamError('language_not_supported');
    if (!text || text.length > MAX_CHARS) throw new SarvamError('too_long');
    if (!open()) throw new SarvamError(gate.problem ?? 'paused');

    const body = {
      text,
      language_code: BULBUL_LANGUAGES[lang],
      model,
      pace,
      // MP3 is about ten times smaller than WAV, so it reaches phones quickly.
      output_audio_codec: 'mp3',
      speech_sample_rate: 24000,
    };
    const speaker = SPEAKERS[lang];
    try {
      let data;
      if (speaker && !refusedSpeakers.has(speaker)) {
        try {
          data = await post({ ...body, speaker });
        } catch (err) {
          if (!(err.status === 400 && /speaker/i.test(err.detail ?? ''))) throw err;
          refusedSpeakers.add(speaker);
          data = await post(body);
        }
      } else {
        data = await post(body);
      }
      const clips = (data.audios ?? []).filter((clip) => typeof clip === 'string' && clip);
      if (!clips.length) throw new SarvamError('no_audio');
      // Long text can come back in parts. MP3 parts can simply be joined.
      const audio = clips.length === 1 ? clips[0] : Buffer.concat(clips.map((clip) => Buffer.from(clip, 'base64'))).toString('base64');
      if (gate.problem) log.info?.('[voice] Sarvam Bulbul works again.');
      gate.problem = null;
      return { audio, mimeType: 'audio/mpeg' };
    } catch (err) {
      const error = err instanceof SarvamError ? err : new SarvamError('error');
      note(error);
      throw error;
    }
  }

  function status() {
    let state = 'off';
    if (enabled) state = open() ? 'ready' : 'paused';
    return {
      enabled,
      model: enabled ? model : null,
      state,
      problem: gate.problem,
      languages: enabled ? Object.keys(BULBUL_LANGUAGES) : [],
    };
  }

  return { enabled, speaks, speak, status };
}

let client = createSarvamClient(config.sarvam);

export const getSarvam = () => client;

// Tests swap in a pretend client. Returns a function that puts the previous one back.
export function setSarvamClient(next) {
  const previous = client;
  client = next;
  return () => {
    client = previous;
  };
}
