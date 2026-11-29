// Google Gemini, used only when GEMINI_API_KEY is set. It does three jobs:
//   1. understands what the person said, in any of our languages (aiUnderstandService.js),
//   2. writes the reply in the person's own language (translationService.js),
//   3. reads the reply aloud (ttsService.js).
// The key stays on the server. What the person said is never written to the logs.
import { config } from '../../config/env.js';

// Worth trying the second model: model missing, too many requests, or Google is busy.
const TRY_OTHER_MODEL = new Set([404, 429, 500, 502, 503, 504]);
const BUSY_PAUSE_MS = 60_000;
const KEY_PAUSE_MS = 10 * 60_000;
// Problems with Gemini itself (shown in /api/voice/status), not with one answer.
const SERVICE_PROBLEMS = new Set(['key_rejected', 'too_many_requests', 'busy', 'model_not_found', 'offline', 'timeout', 'bad_request']);

export class AiError extends Error {
  constructor(code, status = 0) {
    super(`Gemini: ${code}${status ? ` (HTTP ${status})` : ''}`);
    this.name = 'AiError';
    this.code = code;
    this.status = status;
  }
}

function codeFor(status) {
  if (status === 401 || status === 403) return 'key_rejected';
  if (status === 404) return 'model_not_found';
  if (status === 429) return 'too_many_requests';
  if (status >= 500) return 'busy';
  return 'bad_request';
}

// The text of a generateContent answer (thinking parts are skipped).
export function answerText(data) {
  const parts = data?.candidates?.[0]?.content?.parts ?? [];
  return parts
    .filter((part) => !part.thought && typeof part.text === 'string')
    .map((part) => part.text)
    .join('')
    .trim();
}

// The last audio clip of an Interactions API answer: { data: base64, mime_type }.
export function answerAudio(data) {
  return (
    (data?.steps ?? [])
      .flatMap((step) => step?.content ?? [])
      .filter((item) => item?.type === 'audio' && typeof item.data === 'string' && item.data)
      .at(-1) ?? null
  );
}

export function createGeminiClient(settings = {}, { fetch: fetchFn = globalThis.fetch, now = Date.now, log = console } = {}) {
  const { apiKey, url, model, fallbackModel, timeoutMs = 8000, voice = {} } = settings;
  const enabled = Boolean(settings.enabled && apiKey);
  const voiceEnabled = enabled && Boolean(voice.enabled && voice.model);
  const models = [...new Set([model, fallbackModel].filter(Boolean))];
  // Text and voice have separate limits at Google, so one can pause while the other works.
  const gates = { text: { pausedUntil: 0, problem: null }, voice: { pausedUntil: 0, problem: null } };
  // Models that refuse the "think less" setting.
  const noThinking = new Set();

  const open = (gate) => now() >= gate.pausedUntil;

  function note(gate, err) {
    if (!SERVICE_PROBLEMS.has(err.code)) return;
    if (err.code === 'key_rejected') {
      gates.text.pausedUntil = now() + KEY_PAUSE_MS;
      gates.voice.pausedUntil = now() + KEY_PAUSE_MS;
    } else if (err.code === 'too_many_requests') {
      gate.pausedUntil = now() + BUSY_PAUSE_MS;
    }
    if (gate.problem !== err.code) {
      const job = gate === gates.voice ? 'voice' : 'text';
      log.warn(`[ai] Gemini ${job} problem: ${err.code}${err.status ? ` (HTTP ${err.status})` : ''}. The app carries on without it.`);
    }
    gate.problem = err.code;
  }

  function solved(gate) {
    if (gate.problem) log.info?.(`[ai] Gemini ${gate === gates.voice ? 'voice' : 'text'} works again.`);
    gate.problem = null;
  }

  async function post(path, body, ms) {
    let response;
    let data = null;
    try {
      response = await fetchFn(`${url}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(ms),
      });
      data = response.ok ? await response.json() : await response.json().catch(() => null);
    } catch (err) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') throw new AiError('timeout');
      if (err?.name === 'SyntaxError') throw new AiError('bad_answer');
      throw new AiError('offline');
    }
    if (!response.ok) {
      const error = new AiError(codeFor(response.status), response.status);
      // Google's error text never holds what the person said, but keep it short anyway.
      error.detail = String(data?.error?.message ?? '').slice(0, 300);
      throw error;
    }
    return data ?? {};
  }

  const contentBody = ({ system, prompt, schema, temperature }, thinking) => ({
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature,
      maxOutputTokens: 2048,
      responseMimeType: 'application/json',
      responseJsonSchema: schema,
      ...(thinking ? { thinkingConfig: { thinkingLevel: 'minimal' } } : {}),
    },
  });

  async function callModel(name, request) {
    const path = `/models/${encodeURIComponent(name)}:generateContent`;
    const thinking = !noThinking.has(name);
    try {
      return await post(path, contentBody(request, thinking), timeoutMs);
    } catch (err) {
      if (!(thinking && err.status === 400 && /thinking/i.test(err.detail ?? ''))) throw err;
      noThinking.add(name);
      return post(path, contentBody(request, false), timeoutMs);
    }
  }

  // Asks for an answer that fills in the given JSON form. Returns { value, model }.
  async function generateJson({ system, prompt, schema, temperature = 0 }) {
    if (!enabled) throw new AiError('off');
    if (!open(gates.text)) throw new AiError(gates.text.problem ?? 'paused');
    let lastError = new AiError('error');
    for (const name of models) {
      try {
        const data = await callModel(name, { system, prompt, schema, temperature });
        const text = answerText(data);
        if (!text) {
          const blocked = data?.promptFeedback?.blockReason || /SAFETY|PROHIBITED|BLOCK/.test(data?.candidates?.[0]?.finishReason ?? '');
          throw new AiError(blocked ? 'blocked' : 'empty_answer');
        }
        let value;
        try {
          value = JSON.parse(text);
        } catch {
          throw new AiError('bad_answer');
        }
        solved(gates.text);
        return { value, model: data.modelVersion ?? name };
      } catch (err) {
        lastError = err instanceof AiError ? err : new AiError('error');
        // A timeout already made the person wait, so don't make them wait twice.
        if (!TRY_OTHER_MODEL.has(lastError.status)) break;
      }
    }
    note(gates.text, lastError);
    throw lastError;
  }

  // Reads text aloud. Returns { audio: base64 WAV (24 kHz mono), mimeType }.
  async function speak({ text, style }) {
    if (!voiceEnabled) throw new AiError('off');
    if (!open(gates.voice)) throw new AiError(gates.voice.problem ?? 'paused');
    try {
      const content = { type: 'text', text };
      if (style) content.annotations = [{ type: 'speech_metadata', style }];
      const data = await post(
        '/interactions',
        {
          model: voice.model,
          input: [{ type: 'user_input', content: [content] }],
          response_format: { type: 'audio' },
          generation_config: { speech_config: [{ voice: voice.voice }] },
        },
        voice.timeoutMs ?? 30_000,
      );
      const audio = answerAudio(data);
      if (!audio) throw new AiError('no_audio');
      solved(gates.voice);
      return { audio: audio.data, mimeType: audio.mime_type || 'audio/wav' };
    } catch (err) {
      const error = err instanceof AiError ? err : new AiError('error');
      note(gates.voice, error);
      throw error;
    }
  }

  function status() {
    const state = (on, gate) => {
      if (!on) return 'off';
      return open(gate) ? 'ready' : 'paused';
    };
    return {
      enabled,
      model: enabled ? model : null,
      voiceModel: voiceEnabled ? voice.model : null,
      understanding: state(enabled, gates.text),
      voice: state(voiceEnabled, gates.voice),
      problem: gates.text.problem ?? gates.voice.problem ?? null,
    };
  }

  return { enabled, voiceEnabled, generateJson, speak, status };
}

let client = createGeminiClient(config.ai);

export const getAi = () => client;

// Tests swap in a pretend client. Returns a function that puts the previous one back.
export function setAiClient(next) {
  const previous = client;
  client = next;
  return () => {
    client = previous;
  };
}
