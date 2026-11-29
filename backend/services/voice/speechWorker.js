// Runs the Whisper model in its own thread (started by speechToTextService.js).
import { parentPort, workerData } from 'node:worker_threads';
import { env, pipeline, Tensor } from '@huggingface/transformers';
import { pickSpokenLanguage } from './spokenLanguage.js';

const { model, cacheDir, languages } = workerData;
env.cacheDir = cacheDir;
env.allowLocalModels = false;

// The library warns about every small file whose size is not known in advance; that is harmless.
const warn = console.warn;
console.warn = (...args) => {
  if (!String(args[0]).startsWith('Unable to determine content-length')) warn(...args);
};

// Download progress for the first start, sent at most once a second. Only the big model files
// count; the small settings files would make the percent jump around.
const BIG_FILE = 10 * 1024 * 1024;
const files = new Map();
let downloading = false;
let lastSent = 0;
function onProgress(event) {
  if (event.status === 'download') downloading = true;
  if (event.status !== 'progress' || !downloading || !(event.total >= BIG_FILE)) return;
  files.set(event.file, [event.loaded, event.total]);
  const now = Date.now();
  if (now - lastSent < 1000) return;
  lastSent = now;
  let loaded = 0;
  let total = 0;
  for (const [fileLoaded, fileTotal] of files.values()) {
    loaded += fileLoaded;
    total += fileTotal;
  }
  parentPort.postMessage({ type: 'progress', percent: Math.min(99, Math.floor((loaded / total) * 100)) });
}

async function load() {
  const recognizer = await pipeline('automatic-speech-recognition', model, {
    device: 'cpu',
    dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' },
    progress_callback: onProgress,
  });
  // Lets the writing step reuse what was heard (see makeListener), instead of listening twice.
  recognizer.model.forward_params.push('encoder_outputs');
  // One short practice run, so the first real request is not slower than the rest.
  await recognizer(new Float32Array(16000), { language: 'en', task: 'transcribe' });
  return recognizer;
}

// Whisper works in two steps: it listens to the whole recording (the slow part), then writes it
// down word by word. Before the first word it can say how likely each language is. The library
// does not do that part for us, so we do it here, and then write the words in that language.
function makeListener({ model: whisper, processor, tokenizer }) {
  const config = whisper.generation_config;
  const start = new Tensor('int64', BigInt64Array.of(BigInt(config.decoder_start_token_id)), [1, 1]);
  const tokens = languages.map((code) => config.lang_to_id[`<|${code}|>`]);

  async function languageChances(input_features, encoder_outputs) {
    const { logits } = await whisper.forward({ input_features, encoder_outputs, decoder_input_ids: start });
    const scores = tokens.map((token) => logits.data[token]);
    const top = Math.max(...scores);
    const weights = scores.map((score) => Math.exp(score - top));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    return Object.fromEntries(languages.map((code, i) => [code, weights[i] / total]));
  }

  return async function listen(samples, usual, short, maxTokens = 200) {
    const { input_features } = await processor(samples);
    const { encoder_outputs } = await whisper._prepare_encoder_decoder_kwargs_for_generation({
      inputs_tensor: input_features,
      model_inputs: { input_features },
      model_input_name: 'input_features',
      generation_config: {},
    });
    let language = usual ?? 'en';
    try {
      language = pickSpokenLanguage(await languageChances(input_features, encoder_outputs), usual, { short });
    } catch (err) {
      console.warn(`[speech] Could not tell the language, so using ${language}: ${err?.message ?? err}`);
    }
    const ids = await whisper.generate({
      inputs: input_features,
      encoder_outputs,
      language,
      task: 'transcribe',
      max_new_tokens: maxTokens,
    });
    const eos = whisper.generation_config.eos_token_id;
    const lastToken = Number(ids.data[ids.data.length - 1]);
    const truncated = !(Array.isArray(eos) ? eos : [eos]).includes(lastToken);
    return { text: tokenizer.batch_decode(ids, { skip_special_tokens: true })[0] ?? '', language, truncated };
  };
}

function listen(recognizer) {
  const hear = makeListener(recognizer);
  // One recording at a time: the model already uses all processor cores for each one.
  let queue = Promise.resolve();
  parentPort.on('message', ({ id, samples, usual, short, maxTokens }) => {
    queue = queue.then(async () => {
      try {
        const { text, language, truncated } = await hear(samples, usual ?? null, Boolean(short), maxTokens);
        parentPort.postMessage({ type: 'result', id, text, language, truncated });
      } catch (err) {
        parentPort.postMessage({ type: 'result', id, error: err?.message ?? String(err) });
      }
    });
  });
}

const startedAt = Date.now();
try {
  const recognizer = await load();
  listen(recognizer);
  parentPort.postMessage({ type: 'ready', seconds: Math.round((Date.now() - startedAt) / 1000) });
} catch (err) {
  parentPort.postMessage({ type: 'failed', error: err?.message ?? String(err) });
  process.exit(1);
}
