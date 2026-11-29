import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../services/api.js';
import { startRecording } from '../utils/audio.js';

const Recognition = typeof window === 'undefined' ? undefined : (window.SpeechRecognition ?? window.webkitSpeechRecognition);
export const browserCanListen = Boolean(Recognition);
export const canRecord =
  typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined';

const DENIED = new Set(['NotAllowedError', 'SecurityError', 'PermissionDeniedError']);

/**
 * Turns speech into text.
 * mode 'server'  = record here, and the speech model on our server writes it down.
 * mode 'browser' = the browser's own speech service (Chrome / Edge).
 * chosen = the person picked `language` themselves (so it is a good hint for the server).
 * onText(text, { language }) gets the language the server heard (null in browser mode).
 * Gives { phase: idle|listening|transcribing, interim, problem, supported, start, stop, cancel }.
 * problem: denied | unsupported | not_heard | failed | loading
 */
export function useSpeechInput({ mode, language, chosen = true, bcp47, onText }) {
  const [phase, setPhase] = useState('idle');
  const [interim, setInterim] = useState('');
  const [problem, setProblem] = useState(null);
  const active = useRef(null);
  const onTextRef = useRef(onText);
  useEffect(() => {
    onTextRef.current = onText;
  });
  // The language the server heard last time: the best hint for the next recording.
  const lastHeard = useRef(null);
  useEffect(() => {
    lastHeard.current = null;
  }, [language]);

  const finish = useCallback(() => {
    active.current = null;
    setPhase('idle');
    setInterim('');
  }, []);

  const startServer = useCallback(async () => {
    let cancelled = false;
    let recording = null;
    const controller = new AbortController();

    const stop = async () => {
      if (!recording || cancelled) return;
      const current = recording;
      recording = null;
      setPhase('transcribing');
      try {
        const audio = await current.stop();
        // Only a hint: the server works out which language was spoken, and says which.
        const hint = lastHeard.current ?? (chosen ? language : null);
        const result = await api.transcribe({ audio, language: hint, audioFormat: 'wav' }, { signal: controller.signal });
        if (cancelled) return;
        finish();
        const text = result?.text?.trim();
        const heard = result?.language ?? null;
        if (heard) lastHeard.current = heard;
        if (text) onTextRef.current(text, { language: heard });
        else setProblem('not_heard');
      } catch (err) {
        if (cancelled) return;
        finish();
        setProblem(err?.code === 'SPEECH_MODEL_LOADING' ? 'loading' : 'failed');
      }
    };
    const cancel = () => {
      cancelled = true;
      recording?.cancel();
      recording = null;
      controller.abort();
    };

    active.current = { stop, cancel };
    setPhase('listening');
    try {
      const started = await startRecording({ onAutoStop: () => stop() });
      if (cancelled) started.cancel();
      else recording = started;
    } catch (err) {
      if (cancelled) return;
      finish();
      setProblem(DENIED.has(err?.name) ? 'denied' : 'failed');
    }
  }, [language, chosen, finish]);

  const startBrowser = useCallback(() => {
    const recognition = new Recognition();
    recognition.lang = bcp47;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    let finalText = '';
    let lastInterim = '';
    let error = null;

    recognition.onresult = (event) => {
      let interimText = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result.isFinal) finalText += result[0].transcript;
        else interimText += result[0].transcript;
      }
      lastInterim = interimText;
      setInterim(`${finalText} ${interimText}`.trim());
    };
    recognition.onerror = (event) => {
      error = event.error;
    };
    recognition.onend = () => {
      finish();
      const text = (finalText || lastInterim).trim();
      if (text) onTextRef.current(text);
      else if (error === 'not-allowed' || error === 'service-not-allowed') setProblem('denied');
      else if (!error || error === 'no-speech' || error === 'aborted') setProblem('not_heard');
      else setProblem('failed');
    };
    const cancel = () => {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      try {
        recognition.abort();
      } catch {
        // Already stopped.
      }
    };

    active.current = { stop: () => recognition.stop(), cancel };
    setPhase('listening');
    try {
      recognition.start();
    } catch {
      cancel();
      finish();
      setProblem('failed');
    }
  }, [bcp47, finish]);

  const supported = mode === 'server' ? canRecord : mode === 'browser' ? browserCanListen : false;

  const start = useCallback(() => {
    if (active.current) return;
    setProblem(null);
    setInterim('');
    if (mode === 'server' && canRecord) startServer();
    else if (mode === 'browser' && browserCanListen) startBrowser();
    else setProblem('unsupported');
  }, [mode, startServer, startBrowser]);

  const stop = useCallback(() => active.current?.stop(), []);

  const cancel = useCallback(() => {
    active.current?.cancel();
    finish();
  }, [finish]);

  // A new language or listening mode, or leaving the page, ends the current recording.
  useEffect(
    () => () => {
      if (!active.current) return;
      active.current.cancel();
      active.current = null;
      setPhase('idle');
      setInterim('');
    },
    [mode, language],
  );

  const clearProblem = useCallback(() => setProblem(null), []);

  return { phase, interim, problem, supported, start, stop, cancel, clearProblem };
}
