// The optional Gemini helper. Gemini itself is never called here: a pretend Gemini answers instead.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { mergeUnderstanding, shouldAskAi, toUnderstanding } from '../services/voice/aiUnderstandService.js';
import { AiError, createGeminiClient, setAiClient } from '../services/voice/geminiService.js';
import { understand } from '../services/voice/intentService.js';
import { createSarvamClient, setSarvamClient } from '../services/voice/sarvamService.js';
import { serverVoices, textToSpeech } from '../services/voice/ttsService.js';
import { startTestServer, voiceClient } from './helpers.js';

const TODAY = '2026-11-28';
const SETTINGS = {
  enabled: true,
  apiKey: 'test-key',
  url: 'https://gemini.test/v1beta',
  model: 'model-a',
  fallbackModel: 'model-b',
  timeoutMs: 1000,
  voice: { enabled: true, model: 'voice-model', voice: 'Sulafat', timeoutMs: 1000 },
};

// A pretend fetch that answers with the given responses in order and remembers every request.
function fakeFetch(...answers) {
  const requests = [];
  const fetch = async (url, options) => {
    requests.push({ url, headers: options.headers, body: JSON.parse(options.body) });
    const [status, body] = answers[Math.min(requests.length - 1, answers.length - 1)];
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };
  return { fetch, requests };
}
const jsonAnswer = (value, extra = {}) => ({
  candidates: [{ content: { parts: [{ text: 'thinking...', thought: true }, { text: JSON.stringify(value) }] } }],
  ...extra,
});
const quietLog = () => {
  const lines = [];
  return { lines, warn: (line) => lines.push(line), info: (line) => lines.push(line) };
};

describe('checking what the AI understood', () => {
  it('keeps only values that pass our checks', () => {
    const result = toUnderstanding(
      {
        intent: 'SEARCH_HOSPITAL', specialty: 'cardiology', fromSymptom: true, place: 'Jayanagar', nearMe: true,
        date: '2026-02-30', time: '25:00', age: 300, phone: '12345', ordinal: 99,
      },
      { text: 'நெஞ்சு வலி', detectedLanguage: 'ta' },
    );
    assert.equal(result.intent, 'SEARCH_HOSPITAL');
    assert.equal(result.by, 'ai');
    assert.deepEqual(result.entities.specialty, { id: 'cardiology', fromSymptom: true, showCaution: true });
    assert.equal(result.entities.place.key, 'jayanagar');
    for (const dropped of ['nearMe', 'date', 'time', 'age', 'phone', 'ordinal']) assert.equal(result.entities[dropped], undefined, dropped);

    const other = toUnderstanding({ intent: 'FILL_FIELD', place: 'Madurai', ordinal: -1, phone: '+91 98765 43210', age: 70 });
    assert.equal(other.entities.placeQuery, 'Madurai');
    assert.equal(other.entities.ordinal, 'last');
    assert.equal(other.entities.phone, '9876543210');
    assert.deepEqual(other.entities.fields, ['age', 'phone']);
  });

  it('turns answers that do not fit the moment into something safe', () => {
    assert.equal(toUnderstanding({ intent: 'DELETE_EVERYTHING' }).intent, 'UNKNOWN');
    assert.equal(toUnderstanding({ intent: 'CONFIRM' }).intent, 'UNKNOWN');
    assert.equal(toUnderstanding({ intent: 'CONFIRM' }, { screen: { awaiting: 'confirm' } }).intent, 'CONFIRM');
    assert.equal(toUnderstanding({ intent: 'CHANGE_LANGUAGE' }).intent, 'OPEN_LANGUAGE');
    assert.equal(toUnderstanding({ intent: 'CHANGE_LANGUAGE', language: 'ta' }).entities.language, 'ta');
    assert.equal(toUnderstanding({ intent: 'SELECT_RESULT' }).intent, 'UNKNOWN');
    assert.equal(toUnderstanding({ intent: 'GENERAL', reply: '  ' }).intent, 'UNKNOWN');
    const chat = toUnderstanding({ intent: 'GENERAL', reply: 'வணக்கம்!' }, { replyLanguage: 'ta' });
    assert.deepEqual(chat.reply, { text: 'வணக்கம்!', lang: 'ta' });
  });

  it('asks the AI only when the rules need help, and keeps the exact digits the rules heard', () => {
    const restore = setAiClient({ enabled: true });
    try {
      assert.equal(shouldAskAi({ intent: 'EMERGENCY', detectedLanguage: 'ta' }), false);
      assert.equal(shouldAskAi({ intent: 'STOP', detectedLanguage: 'ta' }), false);
      assert.equal(shouldAskAi({ intent: 'UNKNOWN', detectedLanguage: null }), true);
      assert.equal(shouldAskAi({ intent: 'SEARCH_HOSPITAL', detectedLanguage: 'ta' }), true);
      const heartInJayanagar = { specialty: { id: 'cardiology' }, place: { id: 'jayanagar' } };
      assert.equal(shouldAskAi({ intent: 'SEARCH_HOSPITAL', detectedLanguage: 'hi', entities: heartInJayanagar }), false);
      assert.equal(shouldAskAi({ intent: 'SEARCH_HOSPITAL', detectedLanguage: null, entities: heartInJayanagar }), false);
      // "What does the Ayushman card give in a government hospital?" only mentions a hospital.
      assert.equal(shouldAskAi({ intent: 'SEARCH_HOSPITAL', detectedLanguage: 'hi', entities: { hospitalType: 'government' } }), true);
    } finally {
      restore();
    }
    assert.equal(shouldAskAi({ intent: 'UNKNOWN', detectedLanguage: 'ta' }), false, 'AI is off in tests');

    const byRules = understand('hospital near 560011, my number 9876543210', { today: TODAY });
    const byAi = toUnderstanding({ intent: 'SEARCH_HOSPITAL', pincode: '560012', phone: '9876543219', place: 'Somewhere' });
    const merged = mergeUnderstanding(byRules, byAi);
    assert.equal(merged.entities.pincode, '560011');
    assert.equal(merged.entities.phone, '9876543210');
    assert.equal(merged.entities.placeQuery, undefined);
    assert.equal(mergeUnderstanding(byRules, toUnderstanding({ intent: 'UNKNOWN' })), byRules);
  });
});

describe('Gemini client', () => {
  it('tries the second model when the first is busy, and reads the JSON answer', async () => {
    const { fetch, requests } = fakeFetch([503, { error: { message: 'busy' } }], [200, jsonAnswer({ intent: 'HELP' }, { modelVersion: 'model-b-001' })]);
    const log = quietLog();
    const ai = createGeminiClient(SETTINGS, { fetch, log });
    const result = await ai.generateJson({ system: 'sort it', prompt: 'my secret words', schema: { type: 'object' } });
    assert.deepEqual(result, { value: { intent: 'HELP' }, model: 'model-b-001' });
    assert.deepEqual(requests.map((request) => request.url.split('/').pop()), ['model-a:generateContent', 'model-b:generateContent']);
    assert.equal(requests[0].headers['x-goog-api-key'], 'test-key');
    assert.equal(requests[0].body.generationConfig.thinkingConfig.thinkingLevel, 'minimal');
    assert.ok(log.lines.every((line) => !line.includes('my secret words') && !line.includes('test-key')));
  });

  it('asks again without the "think less" setting when a model refuses it', async () => {
    const { fetch, requests } = fakeFetch(
      [400, { error: { message: 'Thinking level is not supported for this model.' } }],
      [200, jsonAnswer({ text: 'ok' })],
    );
    const ai = createGeminiClient(SETTINGS, { fetch, log: quietLog() });
    assert.deepEqual((await ai.generateJson({ system: 's', prompt: 'p', schema: {} })).value, { text: 'ok' });
    assert.equal(requests.length, 2);
    assert.ok(requests[1].url.endsWith('model-a:generateContent'));
    assert.equal(requests[1].body.generationConfig.thinkingConfig, undefined);
  });

  it('pauses for a while after the key is rejected', async () => {
    let clock = 1_000_000;
    const { fetch, requests } = fakeFetch([403, { error: { message: 'API key not valid' } }], [200, jsonAnswer({ ok: true })]);
    const ai = createGeminiClient(SETTINGS, { fetch, log: quietLog(), now: () => clock });
    await assert.rejects(ai.generateJson({ system: 's', prompt: 'p', schema: {} }), (err) => err instanceof AiError && err.code === 'key_rejected');
    assert.equal(requests.length, 1, 'a rejected key is not tried on the second model');
    assert.deepEqual(
      { understanding: ai.status().understanding, voice: ai.status().voice, problem: ai.status().problem },
      { understanding: 'paused', voice: 'paused', problem: 'key_rejected' },
    );
    await assert.rejects(ai.generateJson({ system: 's', prompt: 'p', schema: {} }));
    assert.equal(requests.length, 1, 'no request while paused');

    clock += 11 * 60_000;
    assert.deepEqual((await ai.generateJson({ system: 's', prompt: 'p', schema: {} })).value, { ok: true });
    assert.equal(ai.status().problem, null);
  });

  it('takes the audio clip out of a voice answer', async () => {
    const { fetch, requests } = fakeFetch([
      200,
      { steps: [{ content: [{ type: 'text', text: 'hi' }] }, { content: [{ type: 'audio', data: 'UklGRg==', mime_type: 'audio/wav' }] }] },
    ]);
    const ai = createGeminiClient(SETTINGS, { fetch, log: quietLog() });
    assert.deepEqual(await ai.speak({ text: 'வணக்கம்', style: 'warm' }), { audio: 'UklGRg==', mimeType: 'audio/wav' });
    const { body, url } = requests[0];
    assert.ok(url.endsWith('/interactions'));
    assert.equal(body.model, 'voice-model');
    assert.deepEqual(body.generation_config.speech_config, [{ voice: 'Sulafat' }]);
    assert.deepEqual(body.input[0].content[0].annotations, [{ type: 'speech_metadata', style: 'warm' }]);
  });

  it('does nothing without a key', async () => {
    const ai = createGeminiClient({ ...SETTINGS, apiKey: '' }, { fetch: () => assert.fail('must not call Google') });
    assert.equal(ai.enabled, false);
    await assert.rejects(ai.speak({ text: 'hi' }), (err) => err.code === 'off');
    assert.equal(ai.status().understanding, 'off');
  });
});

describe('Sarvam Bulbul voice', () => {
  const BULBUL = { enabled: true, apiKey: 'sarvam-test-key', url: 'https://sarvam.test', model: 'bulbul:v4-flash', pace: 0.9, timeoutMs: 1000 };

  it("sends the reply in Sarvam's language code and returns MP3", async () => {
    const { fetch, requests } = fakeFetch([200, { request_id: 'r1', audios: ['SUQz'] }]);
    const log = quietLog();
    const voice = createSarvamClient(BULBUL, { fetch, log });
    assert.deepEqual(await voice.speak({ text: 'ନମସ୍କାର', lang: 'or' }), { audio: 'SUQz', mimeType: 'audio/mpeg' });
    const [{ url, headers, body }] = requests;
    assert.equal(url, 'https://sarvam.test/text-to-speech');
    assert.equal(headers['api-subscription-key'], 'sarvam-test-key');
    assert.deepEqual(
      [body.text, body.language_code, body.model, body.pace, body.output_audio_codec],
      ['ନମସ୍କାର', 'od-IN', 'bulbul:v4-flash', 0.9, 'mp3'],
    );
    assert.ok(body.speaker);

    assert.equal(voice.speaks('as'), false);
    await assert.rejects(voice.speak({ text: 'নমস্কাৰ', lang: 'as' }), (err) => err.code === 'language_not_supported');
    assert.equal(requests.length, 1, 'Assamese is not sent to Bulbul');
    assert.equal(log.lines.length, 0);
  });

  it('uses the default voice when the model refuses ours', async () => {
    const { fetch, requests } = fakeFetch(
      [400, { error: { message: 'Speaker ritu_hi_medical is not valid for this model.', code: 'invalid_request_error' } }],
      [200, { audios: ['SUQz'] }],
    );
    const voice = createSarvamClient({ ...BULBUL, model: 'bulbul:v3' }, { fetch, log: quietLog() });
    await voice.speak({ text: 'नमस्ते', lang: 'hi' });
    await voice.speak({ text: 'फिर से नमस्ते', lang: 'hi' });
    assert.deepEqual(
      requests.map((request) => request.body.speaker),
      ['ritu_hi_medical', undefined, undefined],
    );
  });

  it('stops asking for a while when the credit runs out', async () => {
    let clock = 5_000_000;
    const { fetch, requests } = fakeFetch(
      [402, { error: { message: 'No credits available.', code: 'insufficient_quota_error' } }],
      [200, { audios: ['SUQz'] }],
    );
    const log = quietLog();
    const voice = createSarvamClient(BULBUL, { fetch, log, now: () => clock });
    await assert.rejects(voice.speak({ text: 'வணக்கம்', lang: 'ta' }), (err) => err.code === 'out_of_credit');
    assert.deepEqual([voice.status().state, voice.status().problem], ['paused', 'out_of_credit']);
    await assert.rejects(voice.speak({ text: 'வணக்கம்', lang: 'ta' }));
    assert.equal(requests.length, 1, 'no request while paused');
    assert.ok(log.lines.every((line) => !line.includes('வணக்கம்') && !line.includes('sarvam-test-key')));

    clock += 11 * 60_000;
    assert.equal((await voice.speak({ text: 'வணக்கம்', lang: 'ta' })).audio, 'SUQz');
    assert.equal(voice.status().state, 'ready');
  });
});

describe('choosing who reads a reply aloud', () => {
  it('uses Bulbul for its languages, Gemini for the others and when Bulbul fails, then the browser', async () => {
    const used = [];
    const restoreSarvam = setSarvamClient({
      enabled: true,
      speaks: (lang) => ['hi', 'ta'].includes(lang),
      async speak({ text, lang }) {
        used.push(`bulbul:${lang}`);
        if (text.includes('fail')) throw new Error('out of credit');
        return { audio: 'QlVMQlVM', mimeType: 'audio/mpeg' };
      },
      status: () => ({}),
    });
    const restoreAi = setAiClient({
      enabled: true,
      voiceEnabled: true,
      async speak() {
        used.push('gemini');
        return { audio: 'R0VNSU5J', mimeType: 'audio/wav' };
      },
      status: () => ({}),
    });
    try {
      assert.equal((await textToSpeech('வணக்கம்', 'ta')).provider, 'bulbul');
      assert.equal((await textToSpeech('নমস্কাৰ', 'as')).provider, 'gemini');
      assert.equal((await textToSpeech('please fail', 'ta')).provider, 'gemini');
      assert.deepEqual(used, ['bulbul:ta', 'gemini', 'bulbul:ta', 'gemini']);
      assert.equal((await textToSpeech('வணக்கம்', 'ta')).provider, 'bulbul');
      assert.equal(used.length, 4, 'the same reply is not made twice');
      const voices = serverVoices();
      assert.deepEqual([voices.hi, voices.ta, voices.as, voices.ur], ['bulbul', 'bulbul', 'gemini', 'gemini']);
    } finally {
      restoreAi();
      restoreSarvam();
    }
    assert.equal(await textToSpeech('வணக்கம், மீண்டும்', 'ta'), null, 'no server voice left: the browser reads it');
    assert.deepEqual(serverVoices(), {});
  });
});

describe('voice assistant with the AI helper', () => {
  const calls = { understand: [], translate: [], speak: [] };
  let answer = null;
  const pretendAi = {
    enabled: true,
    voiceEnabled: true,
    async generateJson({ prompt, schema }) {
      if (schema.properties.intent) {
        calls.understand.push(prompt);
        if (!answer) throw new AiError('busy', 503);
        return { value: answer, model: 'pretend' };
      }
      calls.translate.push(prompt);
      return { value: { text: `[ta] ${prompt}` }, model: 'pretend' };
    },
    async speak({ text }) {
      calls.speak.push(text);
      return { audio: Buffer.from('RIFF pretend audio').toString('base64'), mimeType: 'audio/wav' };
    },
    status: () => ({ enabled: true, model: 'pretend', voiceModel: 'pretend-voice', understanding: 'ready', voice: 'ready', problem: null }),
  };

  let api;
  let restore;
  before(async () => {
    api = await startTestServer();
    restore = setAiClient(pretendAi);
  });
  after(async () => {
    restore?.();
    await api?.stop();
  });

  it('understands Tamil with the AI, searches our own hospital list, and replies in Tamil', async () => {
    answer = { intent: 'SEARCH_HOSPITAL', specialty: 'cardiology', fromSymptom: true, place: 'Jayanagar' };
    const voice = voiceClient(api);
    const reply = await voice.say('நெஞ்சு வலிக்குது, ஜெயநகர்ல ஆஸ்பத்திரி வேணும்');
    assert.equal(reply.understoodBy, 'ai');
    const shown = reply.actions.find((action) => action.type === 'SHOW_HOSPITALS');
    assert.equal(shown.params.specialty, 'cardiology');
    assert.ok(reply.data.search.count > 0);
    assert.deepEqual([reply.language, reply.reply.language, reply.reply.bcp47], ['ta', 'ta', 'ta-IN']);
    assert.match(reply.reply.text, /^\[ta\] /);
    // The hospital named in the reply comes from our database, and the chest-pain warning is kept.
    assert.match(calls.translate.at(-1), new RegExp(reply.data.search.hospitals[0].name.split(',')[0]));
    assert.match(calls.translate.at(-1), /108/);
    assert.match(calls.understand.at(-1), /Reply language: Tamil \(ta\)/);
  });

  it("uses the AI's friendly answer as it is, also when repeated", async () => {
    answer = { intent: 'GENERAL', reply: 'வணக்கம்! மருத்துவமனை தேட நான் உதவுவேன்.' };
    const translations = calls.translate.length;
    const voice = voiceClient(api, { language: 'ta' });
    const reply = await voice.say('வணக்கம்');
    assert.equal(reply.intent, 'GENERAL');
    assert.deepEqual([reply.reply.text, reply.reply.language], [answer.reply, 'ta']);

    const again = await voice.say('repeat');
    assert.equal(again.reply.text, answer.reply);
    assert.equal(calls.translate.length, translations, 'nothing was translated');
  });

  it('keeps working with its own rules when the AI fails, and never asks it about an emergency', async () => {
    answer = null;
    const voice = voiceClient(api);
    const reply = await voice.say('blah blah blah');
    assert.equal(reply.understoodBy, 'rules');
    assert.equal(reply.intent, 'UNKNOWN');
    assert.match(reply.reply.text, /couldn't understand/);

    const asked = calls.understand.length;
    const emergency = await voice.say('emergency, my father fainted');
    assert.equal(emergency.intent, 'EMERGENCY');
    assert.equal(calls.understand.length, asked);
  });

  it('translates and speaks a reply on request, and shows the AI in the status', async () => {
    const spoken = await api.post('/api/voice/respond', { text: 'Your appointment is booked.', language: 'ta', translate: true });
    assert.equal(spoken.status, 200);
    assert.equal(spoken.body.text, '[ta] Your appointment is booked.');
    assert.deepEqual([spoken.body.language, spoken.body.bcp47, spoken.body.translated], ['ta', 'ta-IN', true]);
    assert.deepEqual([spoken.body.useBrowserVoice, spoken.body.voice, spoken.body.mimeType], [false, 'gemini', 'audio/wav']);
    assert.ok(spoken.body.audio.length > 0);

    const quiet = await api.post('/api/voice/respond', { text: 'hello', language: 'en', speak: false });
    assert.deepEqual([quiet.body.audio, quiet.body.useBrowserVoice], [null, true]);

    const status = await api.get('/api/voice/status');
    assert.deepEqual(
      [status.body.understanding, status.body.translation, status.body.textToSpeech],
      ['ai+rules', 'ai', 'gemini+browser'],
    );
    assert.equal(status.body.serverVoices.ta, 'gemini');
    assert.equal(status.body.bulbul.state, 'off');
  });
});
