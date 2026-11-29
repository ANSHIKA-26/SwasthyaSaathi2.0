// Reads a WAV recording into what Whisper needs: 16 kHz, one channel, numbers between -1 and 1.
import { badRequest } from './errors.js';

export const SAMPLE_RATE = 16000;
export const MAX_SECONDS = 30;

const badAudio = (message, code = 'BAD_AUDIO') => badRequest(message, code);

// "format:bits" -> how to read one number. Format 1 = whole numbers (PCM), 3 = decimal numbers (float).
const READERS = {
  '1:8': (buffer, at) => (buffer.readUInt8(at) - 128) / 128,
  '1:16': (buffer, at) => buffer.readInt16LE(at) / 32768,
  '1:24': (buffer, at) => buffer.readIntLE(at, 3) / 8388608,
  '1:32': (buffer, at) => buffer.readInt32LE(at) / 2147483648,
  '3:32': (buffer, at) => {
    const value = buffer.readFloatLE(at);
    return Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
  },
};

function readChunks(buffer) {
  let format = null;
  let data = null;
  let offset = 12;
  while (offset + 8 <= buffer.length && !data) {
    const id = buffer.toString('ascii', offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (id === 'fmt ' && size >= 16 && start + 16 <= buffer.length) {
      let code = buffer.readUInt16LE(start);
      // "Extensible" WAV files keep the real format at the start of their sub-format ID.
      if (code === 0xfffe && size >= 26 && start + 26 <= buffer.length) code = buffer.readUInt16LE(start + 24);
      format = {
        code,
        channels: buffer.readUInt16LE(start + 2),
        rate: buffer.readUInt32LE(start + 4),
        bits: buffer.readUInt16LE(start + 14),
      };
    } else if (id === 'data') {
      // Some recorders leave the size at 0 (or too big) while recording; use what is really there.
      data = buffer.subarray(start, size === 0 ? buffer.length : Math.min(buffer.length, start + size));
    }
    offset = start + size + (size % 2);
  }
  return { format, data };
}

// Fewer or more numbers per second. Going down, each new number is the average of the old ones it covers.
function resample(input, fromRate) {
  if (fromRate === SAMPLE_RATE) return input;
  const ratio = fromRate / SAMPLE_RATE;
  const output = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < output.length; i += 1) {
    const position = i * ratio;
    if (ratio > 1) {
      const from = Math.floor(position);
      const to = Math.min(input.length, Math.floor(position + ratio));
      let sum = 0;
      for (let j = from; j < to; j += 1) sum += input[j];
      output[i] = sum / Math.max(1, to - from);
    } else {
      const left = Math.floor(position);
      const right = Math.min(left + 1, input.length - 1);
      const part = position - left;
      output[i] = input[left] * (1 - part) + input[right] * part;
    }
  }
  return output;
}

export function decodeWav(buffer, { maxSeconds = MAX_SECONDS } = {}) {
  if (buffer.length < 44 || buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
    throw badAudio('The recording is not a WAV file.');
  }
  const { format, data } = readChunks(buffer);
  const read = format && READERS[`${format.code}:${format.bits}`];
  if (!read || !data || format.channels < 1 || format.channels > 8 || format.rate < 8000 || format.rate > 192000) {
    throw badAudio('This kind of recording cannot be read. Please record again.');
  }
  const bytes = format.bits / 8;
  const frameBytes = bytes * format.channels;
  const frames = Math.floor(data.length / frameBytes);
  if (!frames) throw badAudio('The recording is empty.');
  if (frames / format.rate > maxSeconds) {
    throw badAudio(`Please speak for less than ${maxSeconds} seconds.`, 'AUDIO_TOO_LONG');
  }

  const mono = new Float32Array(frames);
  for (let i = 0; i < frames; i += 1) {
    let sum = 0;
    for (let channel = 0; channel < format.channels; channel += 1) sum += read(data, i * frameBytes + channel * bytes);
    mono[i] = sum / format.channels;
  }
  return resample(mono, format.rate);
}

export function encodeWav(samples) {
  const buffer = Buffer.alloc(44 + samples.length * 2);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((value, i) => {
    const sample = Math.max(-1, Math.min(1, value));
    buffer.writeInt16LE(Math.round(sample * (sample < 0 ? 32768 : 32767)), 44 + i * 2);
  });
  return buffer;
}

const FRAME = SAMPLE_RATE / 50; // 20 ms

// Where is someone speaking? Returns null when it is (almost) only silence, because Whisper may
// invent words for silence. Otherwise returns the recording without the long quiet parts around it.
export function findSpeech(samples, options) {
  return findSpeechAndLength(samples, options)?.samples ?? null;
}

// The same, plus how long the sound itself lasts: { samples, seconds }.
export function findSpeechAndLength(samples, { minSpeechMs = 250, paddingMs = 300 } = {}) {
  const count = Math.floor(samples.length / FRAME);
  if (!count) return null;
  const levels = new Float32Array(count);
  for (let frame = 0; frame < count; frame += 1) {
    let sum = 0;
    for (let i = frame * FRAME; i < (frame + 1) * FRAME; i += 1) sum += samples[i] * samples[i];
    levels[frame] = Math.sqrt(sum / FRAME);
  }
  // The quietest fifth of the recording tells how loud the room is. Speech must be clearly louder,
  // but the limit never goes so high that a soft voice is missed.
  const room = Float32Array.from(levels).sort()[Math.floor(count * 0.2)];
  const limit = Math.min(0.02, Math.max(0.006, room * 2.5));

  let first = -1;
  let last = -1;
  let loud = 0;
  for (let frame = 0; frame < count; frame += 1) {
    if (levels[frame] <= limit) continue;
    loud += 1;
    if (first < 0) first = frame;
    last = frame;
  }
  if (loud * 20 < minSpeechMs) return null;
  const pad = Math.round(paddingMs / 20);
  return {
    samples: samples.subarray(Math.max(0, first - pad) * FRAME, Math.min(samples.length, (last + 1 + pad) * FRAME)),
    seconds: ((last - first + 1) * FRAME) / SAMPLE_RATE,
  };
}
