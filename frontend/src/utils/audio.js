// Records the microphone and turns it into 16 kHz mono WAV (base64) for the speech model on our server.
// Recording stops by itself after a short pause once the person has spoken (or after maxMs).
// Nothing is saved: the audio only lives in memory until it is sent.
export async function startRecording({
  maxMs = 15000, pauseMs = 1600, waitMs = 8000, autoStopOnSilence = true, onAutoStop, onInterrupted,
} = {}) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  let recorder;
  try {
    recorder = new MediaRecorder(stream);
  } catch (err) {
    stream.getTracks().forEach((track) => track.stop());
    throw err;
  }
  const chunks = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size) chunks.push(event.data);
  };

  const stopMeter = watchLoudness(stream, { maxMs, pauseMs, waitMs, autoStopOnSilence, onDone: () => onAutoStop?.() });
  const release = () => {
    stopMeter();
    stream.getTracks().forEach((track) => track.stop());
  };
  let intentional = false;
  let cancelled = false;
  recorder.onstop = () => {
    release();
    if (!intentional && !cancelled) onInterrupted?.();
  };
  recorder.onerror = () => onInterrupted?.();
  for (const track of stream.getAudioTracks()) {
    track.onended = () => {
      if (!intentional && !cancelled) onInterrupted?.();
    };
  }
  try {
    recorder.start();
  } catch (err) {
    release();
    throw err;
  }

  return {
    stop: () =>
      new Promise((resolve, reject) => {
        if (recorder.state === 'inactive') {
          release();
          toWavBase64(new Blob(chunks, { type: recorder.mimeType })).then(resolve, reject);
          return;
        }
        intentional = true;
        recorder.onstop = async () => {
          release();
          try {
            resolve(await toWavBase64(new Blob(chunks, { type: recorder.mimeType })));
          } catch (err) {
            reject(err);
          }
        };
        recorder.stop();
      }),
    cancel: () => {
      cancelled = true;
      recorder.onstop = null;
      if (recorder.state !== 'inactive') recorder.stop();
      release();
    },
  };
}

// Calls onDone once: after `pauseMs` of quiet following speech, after `waitMs` with no speech, or after `maxMs`.
function watchLoudness(stream, { maxMs, pauseMs, waitMs, autoStopOnSilence, onDone }) {
  const startedAt = performance.now();
  let context = null;
  let analyser = null;
  try {
    context = new AudioContext();
    context.resume().catch(() => {});
    analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    context.createMediaStreamSource(stream).connect(analyser);
  } catch {
    analyser = null;
  }
  const samples = new Float32Array(2048);
  let quietest = Infinity;
  let spokeAt = 0;
  let loudAt = 0;
  let done = false;

  const timer = setInterval(() => {
    const now = performance.now();
    const elapsed = now - startedAt;
    // Only judge silence when the loudness meter is really running.
    if (analyser && context.state === 'running') {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) sum += sample * sample;
      const level = Math.sqrt(sum / samples.length);
      quietest = Math.min(quietest, level);
      if (level > Math.max(0.015, quietest * 3)) {
        spokeAt ||= now;
        loudAt = now;
      }
    }
    const meterWorks = analyser && context.state === 'running';
    const finished =
      elapsed >= maxMs || (autoStopOnSilence && ((spokeAt && now - loudAt >= pauseMs) || (meterWorks && !spokeAt && elapsed >= waitMs)));
    if (finished && !done) {
      done = true;
      onDone();
    }
  }, 100);

  return () => {
    clearInterval(timer);
    context?.close().catch(() => {});
  };
}

async function toWavBase64(blob, rate = 16000) {
  const context = new AudioContext();
  let decoded;
  try {
    decoded = await context.decodeAudioData(await blob.arrayBuffer());
  } finally {
    context.close().catch(() => {});
  }

  const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * rate)), rate);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  const samples = (await offline.startRendering()).getChannelData(0);

  const bytes = encodeWav(samples, rate);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

// The bytes of a 16-bit mono WAV file, made from samples between -1 and 1.
export function encodeWav(samples, rate) {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (offset, value) => [...value].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, i) => {
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  });
  return new Uint8Array(view.buffer);
}
