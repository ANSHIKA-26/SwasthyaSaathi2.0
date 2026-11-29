import { useCallback, useEffect, useRef, useState } from 'react';
import { BackButton } from '../components/BackButton.jsx';
import { useLanguage } from '../hooks/useLanguage.js';
import { canRecord, useSpeechInput } from '../hooks/useSpeechInput.js';
import { api } from '../services/api.js';
import { errorText } from '../translations/index.js';
import { startRecording } from '../utils/audio.js';
import { stopBrowserSpeech } from '../utils/speech.js';
import { speakText, stopVoice } from '../utils/voicePlayer.js';

const timestamp = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const emptyMedicine = () => ({ name: '', instructions: '', source: 'prescription' });

function VisitAudio({ visitId, t, audioRef }) {
  const [url, setUrl] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    let active = true;
    let objectUrl;
    const controller = new AbortController();
    api.doctorVisitAudio(visitId, { signal: controller.signal }).then((blob) => {
      if (!active) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    }).catch((err) => {
      if (active && err.name !== 'AbortError') setError(errorText(t, err));
    });
    return () => {
      active = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [visitId, t]);
  return (
    <div className="space-y-2">
      <h3 className="text-xl font-bold">{t('visits.original')}</h3>
      {error && <p role="alert" className="text-danger">{error}</p>}
      {url ? (
        <audio ref={audioRef} controls src={url} className="w-full" onPlay={() => { stopVoice(); stopBrowserSpeech(); }} />
      ) : !error && <p role="status">{t('common.loading')}</p>}
    </div>
  );
}

function MedicationReview({ visit, busy, onSave, t }) {
  const [medications, setMedications] = useState(() => visit.medications.map(({ name, instructions, source }) => ({ name, instructions, source })));
  const [confirmed, setConfirmed] = useState(false);
  const change = (i, field, value) => {
    setConfirmed(false);
    setMedications((current) => current.map((medicine, index) => index === i ? { ...medicine, [field]: value } : medicine));
  };
  return (
    <details className="card space-y-3">
      <summary className="cursor-pointer text-xl font-bold">{t('visits.reviewTitle')}</summary>
      <p className="text-base text-muted">{t('visits.reviewHelp')}</p>
      <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); onSave({ medications, confirmed }); }}>
        {medications.map((medicine, i) => (
          <fieldset key={i} className="space-y-2 rounded-xl border border-line p-3">
            <legend className="font-bold">{t('visits.medicineNumber', { number: i + 1 })}</legend>
            <label className="label" htmlFor={`medicine-name-${i}`}>{t('visits.medicineName')}</label>
            <input id={`medicine-name-${i}`} className="input" value={medicine.name} required maxLength={100}
              onChange={(event) => change(i, 'name', event.target.value)} />
            <label className="label" htmlFor={`medicine-instructions-${i}`}>{t('visits.instructions')}</label>
            <textarea id={`medicine-instructions-${i}`} className="input" rows={3} value={medicine.instructions} required maxLength={800}
              onChange={(event) => change(i, 'instructions', event.target.value)} />
            <label className="label" htmlFor={`medicine-source-${i}`}>{t('visits.source')}</label>
            <select id={`medicine-source-${i}`} className="input" value={medicine.source}
              onChange={(event) => change(i, 'source', event.target.value)}>
              <option value="prescription">{t('visits.prescription')}</option>
              <option value="doctor">{t('visits.doctorConfirmed')}</option>
            </select>
            <button type="button" className="btn btn-secondary" onClick={() => {
              setMedications((current) => current.filter((_, index) => index !== i)); setConfirmed(false);
            }}>{t('visits.removeMedicine')}</button>
          </fieldset>
        ))}
        <button type="button" className="btn btn-secondary" disabled={busy || medications.length >= 10}
          onClick={() => { setMedications((current) => [...current, emptyMedicine()]); setConfirmed(false); }}>
          {t('visits.addMedicine')}
        </button>
        <label className="flex items-start gap-3 text-lg">
          <input type="checkbox" className="mt-1 h-6 w-6 shrink-0" checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)} />
          {t('visits.checkedConsent')}
        </label>
        <button className="btn btn-primary" disabled={busy || !confirmed}>{t('visits.saveChecked')}</button>
      </form>
    </details>
  );
}

function VisitQuestions({ t, disabled, input, question, setQuestion, onAsk, onRead, onReplay, onPlayPassage, stopPlayback, answer, outputLanguages, answerLanguage, setAnswerLanguage }) {
  const questionRef = useRef(null);
  return (
    <div className="space-y-3">
      <h3 className="text-xl font-bold">{t('visits.chooseAction')}</h3>
      <div className="grid gap-2 sm:grid-cols-2">
        <button className="btn btn-primary" disabled={disabled} onClick={() => questionRef.current?.focus()}>
          {t('visits.askTitle')}
        </button>
        <button className="btn btn-secondary" disabled={disabled} onClick={onReplay}>{t('visits.replay')}</button>
      </div>
      <p className="text-base text-muted">{t('visits.askHelp')}</p>
      <label className="label" htmlFor="visit-answer-language">{t('visits.answerLanguage')}</label>
      <select id="visit-answer-language" className="input" value={answerLanguage} disabled={disabled}
        onChange={(event) => setAnswerLanguage(event.target.value)}>
        {outputLanguages.map((item) => <option key={item.code} value={item.code}>{item.nativeName} ({item.name})</option>)}
      </select>
      <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); input.cancel(); stopPlayback(); onAsk(question); }}>
        <label className="label" htmlFor="visit-question">{t('visits.question')}</label>
        <input ref={questionRef} id="visit-question" className="input" value={question} maxLength={500} disabled={disabled}
          onChange={(event) => setQuestion(event.target.value)} autoComplete="off" dir="auto" />
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary" disabled={disabled || !question.trim()}>{t('visits.ask')}</button>
          <button type="button" className="btn btn-secondary" disabled={disabled || input.phase === 'transcribing' || !canRecord}
            onClick={() => { stopPlayback(); if (input.phase === 'listening') input.stop(); else input.start(); }}>
            {input.phase === 'listening' ? t('voice.tapToStop') : t('visits.askVoice')}
          </button>
        </div>
      </form>
      {input.phase !== 'idle' && <p role="status">{t(input.phase === 'listening' ? 'voice.listening' : 'voice.transcribing')}</p>}
      {input.problem && <p role="alert" className="text-danger">{t(`visits.input.${input.problem}`)}</p>}
      {answer && (
        <div role="status" className="space-y-3 rounded-xl bg-brand-soft p-3">
          <p className="text-base font-semibold">{t(answer.contextual ? 'visits.answerContext' : answer.by === 'ai' ? 'visits.answerAi' : answer.by === 'safety' ? 'visits.answerSafety' : 'visits.answerBackup')}</p>
          <p className="whitespace-pre-line text-lg" dir="auto">{answer.text}</p>
          {answer.translated && <p className="text-base">{t('visits.translated')}</p>}
          {answer.translationFailed && <p className="text-base text-danger">{t('visits.translationFailed')}</p>}
          {answer.medication && <p>{t('visits.source')}: {t(answer.medication.source === 'doctor' ? 'visits.doctorConfirmed' : 'visits.prescription')}</p>}
          <p className="text-lg font-semibold">{t('visits.replayOffer')}</p>
          <button className="btn btn-primary" disabled={disabled} onClick={onReplay}>{t('visits.replay')}</button>
          <div className="flex flex-wrap gap-2">
            {answer.passages.map((passage) => (
              <button key={passage.id} className="chip font-semibold" disabled={disabled} onClick={() => onPlayPassage(passage)}>
                {t('visits.playPart')} {timestamp(passage.start)}–{timestamp(passage.end)}
              </button>
            ))}
            <button className="btn btn-secondary" disabled={disabled || answer.translationFailed} onClick={() => onRead(answer.text, answer.language)}>{t('voice.readAgain')}</button>
            <button className="btn btn-secondary" onClick={stopPlayback}>{t('voice.stop')}</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function DoctorVisits() {
  const { t, uiLanguage, languages, language: preferredLanguage } = useLanguage();
  const [visits, setVisits] = useState([]);
  const [visit, setVisit] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [doctorName, setDoctorName] = useState('');
  const [language, setLanguage] = useState(preferredLanguage || 'en');
  const [answerLanguage, setAnswerLanguage] = useState(uiLanguage === 'hi' ? 'hi' : 'en');
  const [supportedLanguages, setSupportedLanguages] = useState(null);
  const [preparingVoice, setPreparingVoice] = useState(false);
  const [complete, setComplete] = useState(false);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [pending, setPending] = useState(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState(null);
  const [deleteAsked, setDeleteAsked] = useState(false);
  const recorder = useRef(null);
  const cancelled = useRef(false);
  const stopRecordingRef = useRef(null);
  const audioRef = useRef(null);
  const bcp47 = languages.find((item) => item.code === language)?.bcp47 ?? 'en-IN';

  const refresh = useCallback(async () => {
    const data = await api.doctorVisits();
    setVisits(data.visits);
  }, []);
  useEffect(() => { Promise.resolve().then(refresh).catch((err) => setError(errorText(t, err))); }, [refresh, t]);
  useEffect(() => {
    api.doctorVisitLanguages().then((data) => {
      setSupportedLanguages(data);
      setLanguage((current) => data.input.some((item) => item.code === current) ? current : 'en');
      setAnswerLanguage((current) => data.output.some((item) => item.code === preferredLanguage) ? preferredLanguage : current);
    }).catch((err) => setError(errorText(t, err)));
  }, [preferredLanguage, t]);
  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);
    const hidden = () => { if (document.hidden) stopRecordingRef.current?.(true); };
    const leaving = (event) => { event.preventDefault(); event.returnValue = ''; };
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('beforeunload', leaving);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('beforeunload', leaving);
    };
  }, [recording]);
  useEffect(() => () => {
    cancelled.current = true;
    recorder.current?.cancel();
    stopVoice();
  }, []);

  const perform = async (label, action) => {
    setBusy(label);
    setError(null);
    try { await action(); } catch (err) { setError(errorText(t, err)); } finally { setBusy(null); }
  };
  const stopPlayback = () => { audioRef.current?.pause(); stopVoice(); stopBrowserSpeech(); };
  const read = (text, code = answerLanguage) => {
    stopPlayback();
    speakText(text, {
      language: code, bcp47: languages.find((item) => item.code === code)?.bcp47 ?? 'en-IN',
      serverVoice: true, onWaiting: setPreparingVoice,
    });
  };
  const playPassage = (passage) => {
    stopPlayback();
    const audio = audioRef.current;
    if (!audio) { setError(t('visits.audioLoading')); return; }
    audio.currentTime = passage.start;
    audio.play().catch(() => setError(t('visits.audioFailed')));
  };
  const replay = () => {
    input.cancel();
    playPassage({ start: 0 });
  };

  const ask = async (text) => {
    if (!visit || busy || recording || !text.trim()) return;
    setQuestion(text);
    setAnswer(null);
    await perform('questions', async () => {
      const result = await api.askDoctorVisit(visit.id, { question: text, language: answerLanguage });
      setAnswer(result);
      if (!result.translationFailed) read(result.text, result.language);
    });
  };
  const input = useSpeechInput({
    mode: 'server', language, bcp47, onText: (text) => ask(text),
  });

  const stopRecording = async (interrupted = false) => {
    const current = recorder.current;
    if (!current) return;
    recorder.current = null;
    setRecording(false);
    setBusy('encoding');
    try {
      const audio = await current.stop();
      if (!cancelled.current) {
        setPending({ audio, interrupted });
        setComplete(false);
      }
    } catch (err) {
      if (!cancelled.current) setError(`${t('visits.recordFailed')} ${err.message}`);
    } finally { if (!cancelled.current) setBusy(null); }
  };
  useEffect(() => { stopRecordingRef.current = stopRecording; });

  const begin = () => perform('starting', async () => {
    stopPlayback();
    input.cancel();
    cancelled.current = false;
    const current = await startRecording({
      maxMs: 175000, autoStopOnSilence: false,
      onAutoStop: () => stopRecordingRef.current?.(true),
      onInterrupted: () => stopRecordingRef.current?.(true),
    });
    if (cancelled.current) { current.cancel(); return; }
    recorder.current = current;
    setSeconds(0);
    setRecording(true);
  });
  const save = () => perform('saving', async () => {
    const saved = await api.saveDoctorVisit({
      doctorName, language, audio: pending.audio, demoOnly: true, interrupted: pending.interrupted || !complete,
    });
    setVisit(saved);
    setPending(null);
    setAnswer(null);
    setDeleteAsked(false);
    await refresh();
    setBusy('transcribing');
    try {
      const ready = await api.transcribeDoctorVisit(saved.id);
      setVisit(ready);
    } finally {
      await refresh();
      setVisit(await api.doctorVisit(saved.id));
    }
  });
  const choose = (item) => perform('loading', async () => {
    stopPlayback(); input.cancel();
    const selected = await api.doctorVisit(item.id);
    setVisit(selected); setLanguage(selected.language); setAnswer(null); setQuestion(''); setDeleteAsked(false);
  });
  const retry = () => perform('transcribing', async () => {
    try { setVisit(await api.transcribeDoctorVisit(visit.id)); }
    finally { await refresh(); setVisit(await api.doctorVisit(visit.id)); }
  });
  const checked = (body) => perform('review', async () => {
    setVisit(await api.reviewDoctorVisit(visit.id, body));
    setAnswer(null);
  });
  const remove = () => perform('delete', async () => {
    stopPlayback(); input.cancel();
    await api.deleteDoctorVisit(visit.id);
    setVisit(null); setAnswer(null); setDeleteAsked(false);
    await refresh();
  });
  const disabled = Boolean(busy) || recording;
  const recordingUnavailable = !canRecord;

  return (
    <div className="space-y-5">
      <BackButton />
      <h1 className="page-title">{t('visits.title')}</h1>
      <p className="text-lg">{t('visits.intro')}</p>
      <p className="rounded-xl border border-line p-3 text-base text-muted">{t('visits.privacy')}</p>
      {error && <p role="alert" className="rounded-xl bg-danger-soft p-3 text-lg text-danger">{error}</p>}
      {busy && <p role="status" className="text-lg font-semibold">{t(`visits.busy.${busy}`)}</p>}
      {preparingVoice && <p role="status">{t('voice.preparingVoice')}</p>}
      <section className="card space-y-3" aria-labelledby="record-title">
        <h2 id="record-title" className="text-2xl font-bold">{t('visits.recordTitle')}</h2>
        <p className="text-base text-muted">{t('visits.recordHelp')}</p>
        <label className="label" htmlFor="visit-doctor">{t('visits.doctorName')}</label>
        <input id="visit-doctor" className="input" value={doctorName} maxLength={100} disabled={disabled || Boolean(pending)}
          onChange={(event) => setDoctorName(event.target.value)} autoComplete="off" />
        <label className="label" htmlFor="visit-language">{t('visits.language')}</label>
        <select id="visit-language" className="input" value={language} disabled={disabled || Boolean(pending)}
          onChange={(event) => setLanguage(event.target.value)}>
          {(supportedLanguages?.input ?? []).map((item) => <option key={item.code} value={item.code}>{item.nativeName} ({item.name})</option>)}
        </select>
        {recordingUnavailable && <p role="alert">{t('visits.micUnavailable')}</p>}
        {recording ? (
          <div className="space-y-3">
            <p role="status" className="text-xl font-bold text-danger">{t('visits.recording')} {timestamp(seconds)}</p>
            <button className="btn btn-danger" onClick={() => stopRecording(false)}>{t('visits.stopRecording')}</button>
          </div>
        ) : !pending && (
          <button className="btn btn-primary" disabled={disabled || recordingUnavailable || !doctorName.trim() || !supportedLanguages}
            onClick={begin}>{t('visits.start')}</button>
        )}
        {pending && (
          <div className="space-y-3">
            {pending.interrupted ? <p className="font-semibold text-danger">{t('visits.interrupted')}</p> : (
              <label className="flex items-start gap-3 text-lg">
                <input type="checkbox" className="mt-1 h-6 w-6 shrink-0" checked={complete}
                  onChange={(event) => setComplete(event.target.checked)} />
                {t('visits.complete')}
              </label>
            )}
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-primary" disabled={disabled} onClick={save}>{t('visits.save')}</button>
              <button className="btn btn-secondary" disabled={disabled} onClick={() => setPending(null)}>{t('visits.discard')}</button>
            </div>
          </div>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="visit-list-title">
        <h2 id="visit-list-title" className="text-2xl font-bold">{t('visits.saved')}</h2>
        {!visits.length && <p className="text-lg">{t('visits.none')}</p>}
        <ul className="space-y-2">
          {visits.map((item) => (
            <li key={item.id}>
              <button className={`btn w-full justify-between ${visit?.id === item.id ? 'btn-primary' : 'btn-secondary'}`}
                disabled={disabled || Boolean(pending)} onClick={() => choose(item)}>
                <span>{item.doctorName} — {new Date(item.createdAt).toLocaleDateString(bcp47)}</span>
                <span>{t(`visits.status.${item.status}`)}{item.interrupted ? ` · ${t('visits.incomplete')}` : ''}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {visit && (
        <section className="card space-y-5" aria-labelledby="visit-detail-title">
          <h2 id="visit-detail-title" className="text-2xl font-bold">{visit.doctorName}</h2>
          <p className="text-base text-muted">{t('visits.expires', { date: new Date(visit.expiresAt).toLocaleDateString(bcp47) })}</p>
          <p className="rounded-xl bg-warn-soft p-3 text-lg text-warn-ink">{t('visits.unverified')}</p>
          {visit.interrupted && <p role="alert" className="text-danger">{t('visits.interrupted')}</p>}
          <VisitQuestions t={t} disabled={disabled} input={input} question={question} setQuestion={setQuestion}
            onAsk={ask} onRead={read} onReplay={replay} onPlayPassage={playPassage} stopPlayback={stopPlayback} answer={answer}
            outputLanguages={supportedLanguages?.output ?? []} answerLanguage={answerLanguage}
            setAnswerLanguage={(code) => { stopPlayback(); setAnswerLanguage(code); setAnswer(null); }} />
          {!recording && <VisitAudio key={visit.id} visitId={visit.id} t={t} audioRef={audioRef} />}
          {['recorded', 'failed', 'transcribing'].includes(visit.status) && (
            <button className="btn btn-secondary" disabled={disabled} onClick={retry}>{t('visits.retryTranscript')}</button>
          )}
          {visit.segments.length > 0 && (
            <details className="space-y-3">
              <summary className="cursor-pointer text-xl font-bold">{t('visits.showTranscript')}</summary>
              <h3 className="text-xl font-bold">{t('visits.summary')}</h3>
              <p className="text-base text-muted">{t('visits.summaryHelp')}</p>
              {visit.summary.length ? visit.summary.map((group) => (
                <div key={group.id} className="space-y-1">
                  <h4 className="text-lg font-bold">{t(`visits.group.${group.id}`)}</h4>
                  {group.passages.map((id) => <p key={id} dir="auto">{visit.segments.find((segment) => segment.id === id)?.text}</p>)}
                </div>
              )) : <p>{t('visits.noSummary')}</p>}
              <div className="flex flex-wrap gap-2">
                <button className="btn btn-secondary" disabled={disabled} onClick={() => read(visit.segments.map((segment) => segment.text).join(' '), visit.transcriptLanguages?.length === 1 ? visit.transcriptLanguages[0] : visit.language)}>{t('visits.readTranscript')}</button>
                <button className="btn btn-secondary" onClick={stopPlayback}>{t('voice.stop')}</button>
              </div>
              <h3 className="text-xl font-bold">{t('visits.transcript')}</h3>
              <p className="text-base text-muted">{t('visits.timestamps')}</p>
              <ol className="space-y-3">
                {visit.segments.map((segment) => (
                  <li key={segment.id} className="rounded-xl border border-line p-3">
                    <button className="chip font-semibold" disabled={disabled} onClick={() => playPassage(segment)}>
                      {t('visits.playPart')} {timestamp(segment.start)}–{timestamp(segment.end)}
                    </button>
                    <p className="mt-2 text-lg" dir="auto">{segment.text}</p>
                  </li>
                ))}
              </ol>
              {!visit.interrupted && <MedicationReview key={`${visit.id}:${JSON.stringify(visit.medications)}`} visit={visit} busy={disabled} onSave={checked} t={t} />}
            </details>
          )}
          <div className="border-t border-line pt-3">
            {deleteAsked ? (
              <div className="space-y-2">
                <p className="font-semibold">{t('visits.deleteAsk')}</p>
                <button className="btn btn-danger" disabled={disabled} onClick={remove}>{t('visits.deleteYes')}</button>{' '}
                <button className="btn btn-secondary" disabled={disabled} onClick={() => setDeleteAsked(false)}>{t('visits.keep')}</button>
              </div>
            ) : <button className="btn btn-danger" disabled={disabled} onClick={() => setDeleteAsked(true)}>{t('visits.delete')}</button>}
          </div>
        </section>
      )}
    </div>
  );
}
