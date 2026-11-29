import { useState } from 'react';
import { useLanguage } from '../hooks/useLanguage.js';
import { browserCanListen, canRecord, useSpeechInput } from '../hooks/useSpeechInput.js';
import { useVoice } from '../hooks/useVoice.js';

const PROBLEM_TEXT = {
  denied: 'voice.micDenied',
  unsupported: 'voice.micUnsupported',
  not_heard: 'voice.notHeard',
  failed: 'voice.failed',
  loading: 'voice.modelLoading',
};

function MicIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-9 w-9" fill="currentColor">
      <path d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-6a3.5 3.5 0 1 0-7 0v6A3.5 3.5 0 0 0 12 15Z" />
      <path d="M18.5 11.5a1 1 0 1 0-2 0 4.5 4.5 0 0 1-9 0 1 1 0 1 0-2 0 6.5 6.5 0 0 0 5.5 6.42V20H8.5a1 1 0 1 0 0 2h7a1 1 0 1 0 0-2H13v-2.08a6.5 6.5 0 0 0 5.5-6.42Z" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-8 w-8" fill="currentColor">
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  );
}

// Which speech-to-text is used right now, said plainly.
function listeningMode(speech, language, info) {
  if (speech?.state === 'ready' && speech.languages?.includes(language) && canRecord) {
    return { mode: 'server', note: ['voice.modeServer', { model: speech.name }] };
  }
  const mode = browserCanListen ? 'browser' : 'none';
  if (speech?.state === 'loading') return { mode, note: [mode === 'none' ? 'voice.modeLoadingType' : 'voice.modeLoading'] };
  if (speech?.state === 'ready' && mode === 'browser') {
    return { mode, note: ['voice.modeOtherLanguage', { language: info.name }] };
  }
  return { mode, note: [mode === 'none' ? 'voice.modeNone' : 'voice.modeBrowser'] };
}

export function VoiceAssistant() {
  const { t, language, info, languages, chosen, setLanguage } = useLanguage();
  const voice = useVoice();
  const [typed, setTyped] = useState('');
  const [hiddenReplyId, setHiddenReplyId] = useState(null);

  // The reply comes in the language the server heard. If the person has not picked a language
  // yet, the screen changes to that language too.
  const onHeard = (text, heard) => {
    const spoken = heard?.language ?? null;
    if (spoken && !chosen && spoken !== language) setLanguage(spoken);
    voice.sendText(text, { spokenLanguage: spoken });
  };

  const { mode, note } = listeningMode(voice.status?.speech, language, info);
  const input = useSpeechInput({ mode, language, chosen, bcp47: info.bcp47 ?? 'en-IN', onText: onHeard });
  const listening = input.phase === 'listening';

  const reply = voice.reply && voice.reply.id !== hiddenReplyId ? voice.reply : null;
  const replyLanguage =
    reply && reply.language && reply.language !== language
      ? languages.find((item) => item.code === reply.language)
      : null;

  let statusText = t('voice.tapToSpeak');
  if (listening) statusText = input.interim || t('voice.listening');
  else if (input.phase === 'transcribing') statusText = t('voice.transcribing');
  else if (voice.locating) statusText = t('voice.locating');
  else if (voice.busy) statusText = t('voice.thinking');
  else if (voice.preparingVoice) statusText = t('voice.preparingVoice');
  else if (input.problem) statusText = t(PROBLEM_TEXT[input.problem]);

  const onMic = () => {
    if (listening) {
      input.stop();
      return;
    }
    if (input.phase === 'transcribing') return;
    voice.stopSpeaking();
    if (input.problem === 'loading') voice.refreshStatus();
    input.start();
  };

  const onSubmit = (event) => {
    event.preventDefault();
    const text = typed.trim();
    if (!text) return;
    input.cancel();
    input.clearProblem();
    voice.sendText(text);
    setTyped('');
  };

  return (
    <section
      aria-label={t('voice.region')}
      className="sticky bottom-0 z-[1100] border-t-2 border-line bg-surface shadow-[0_-4px_16px_rgba(0,0,0,0.12)]"
    >
      <div className="mx-auto max-w-5xl space-y-2 px-3 py-2">
        <div aria-live="polite" dir="auto">
          {reply && (
            <div className="rounded-xl bg-brand-soft p-3">
              {voice.heard && (
                <p className="text-base text-muted">
                  <span className="font-semibold">{t('voice.youSaid')}:</span> {voice.heard}
                </p>
              )}
              <p className="max-h-40 overflow-y-auto text-lg font-medium">{reply.text}</p>
              {replyLanguage && (
                <p className="text-sm text-muted">{t('voice.replyIn', { language: replyLanguage.nativeName })}</p>
              )}
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className="chip font-semibold" onClick={() => voice.speak(reply.text, reply)}>
                  🔊 {t('voice.readAgain')}
                </button>
                <button type="button" className="chip font-semibold" onClick={voice.stopSpeaking}>
                  ⏹ {t('voice.stop')}
                </button>
                <button
                  type="button"
                  className="chip font-semibold"
                  onClick={() => {
                    voice.stopSpeaking();
                    setHiddenReplyId(reply.id);
                  }}
                >
                  ✕ {t('voice.hide')}
                </button>
              </div>
            </div>
          )}
        </div>

        <p className="text-base font-medium text-muted" role="status" dir="auto">
          {statusText}
        </p>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onMic}
            disabled={input.phase === 'transcribing'}
            aria-pressed={listening}
            aria-label={listening ? t('voice.tapToStop') : t('voice.tapToSpeak')}
            className={`flex h-18 w-18 shrink-0 items-center justify-center rounded-full text-on-brand shadow-md transition-colors disabled:opacity-60 ${
              listening ? 'listening bg-danger' : 'bg-brand hover:bg-brand-dark'
            }`}
          >
            {listening ? <StopIcon /> : <MicIcon />}
          </button>
          <form className="flex min-w-0 flex-1 gap-2" onSubmit={onSubmit}>
            <label htmlFor="voice-text" className="sr-only">
              {t('voice.typeLabel')}
            </label>
            <input
              id="voice-text"
              className="input min-w-0 flex-1"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              placeholder={t('voice.placeholder')}
              maxLength={500}
              autoComplete="off"
              dir="auto"
            />
            <button type="submit" className="btn btn-primary shrink-0" disabled={voice.busy || !typed.trim()}>
              {t('voice.send')}
            </button>
          </form>
        </div>

        <p className="text-sm text-muted">{t(...note)}</p>
      </div>
    </section>
  );
}
