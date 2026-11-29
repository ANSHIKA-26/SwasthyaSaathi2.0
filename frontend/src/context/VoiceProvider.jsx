import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useApp } from '../hooks/useApp.js';
import { useLanguage } from '../hooks/useLanguage.js';
import { api, toQuery } from '../services/api.js';
import { errorText } from '../translations/index.js';
import { toServerForm } from '../utils/booking.js';
import { getPosition } from '../utils/location.js';
import { goBack, keepTrying, session } from '../utils/storage.js';
import { speakText, stopVoice, unlockAudioOnFirstTap } from '../utils/voicePlayer.js';
import { VoiceContext } from './contexts.js';

const SESSION_KEY = 'ss.voiceSession';
const SCREENS = ['home', 'language', 'results', 'hospital', 'opd', 'booking', 'appointments', 'guidance', 'emergency'];
const STEPS = ['department', 'date', 'time', 'details', 'review'];
const PATHS = { home: '/', language: '/language', appointments: '/appointments', guidance: '/guidance', emergency: '/emergency' };
const OBJECT_ID = /^[a-f\d]{24}$/i;
const OPTION = /^[\w:-]{1,40}$/;

// Only send what the server accepts, so one odd value never breaks the voice helper.
function cleanScreen(screen, departmentIds) {
  const clean = {};
  if (SCREENS.includes(screen?.name)) clean.name = screen.name;
  if (STEPS.includes(screen?.step)) clean.step = screen.step;
  if (OBJECT_ID.test(screen?.hospitalId ?? '')) clean.hospitalId = screen.hospitalId;
  if (screen?.specialty && departmentIds.includes(screen.specialty)) clean.specialty = screen.specialty;
  if (Array.isArray(screen?.resultIds)) clean.resultIds = screen.resultIds.filter((id) => OBJECT_ID.test(id)).slice(0, 50);
  if (Array.isArray(screen?.options)) clean.options = screen.options.filter((option) => OPTION.test(option)).slice(0, 30);
  if (['confirm', 'location'].includes(screen?.awaiting)) clean.awaiting = screen.awaiting;
  return clean;
}

// The voice helper. `ui` holds the React state setters. The provider gives it the newest page state
// (language, navigate, ...) after every render through setContext.
function createEngine(ui) {
  let context = null;
  let rawScreen = {};
  let sessionId = session.get(SESSION_KEY);
  let requestNo = 0;
  let replyNo = 0;

  const get = () => context;
  const setContext = (next) => {
    context = next;
  };

  // Pages call this while they appear, so only store it here; it is checked when something is sent.
  const setScreen = (next) => {
    rawScreen = next ?? {};
  };

  // On the booking page, always send the newest form (it may have changed a moment ago).
  const currentScreen = () => {
    const screen = cleanScreen(rawScreen, get()?.departmentIds ?? []);
    if (screen.name !== 'booking') return screen;
    const booking = get().app.getBooking();
    if (booking.hospitalId !== screen.hospitalId || booking.result) return screen;
    return { ...screen, step: booking.step, form: toServerForm(booking.form) };
  };

  const stopSpeaking = () => stopVoice();

  // Reads text aloud in `language`: with our server's voice when it has one for it, else the browser's voice.
  // While a key is empty on the server, the server is always asked, so the answer is "API key not set".
  const speak = (text, { language, bcp47 } = {}) => {
    const { uiLanguage, languages, serverVoices, apiKeyNotSet } = get();
    const code = language ?? uiLanguage;
    speakText(text, {
      language: code,
      bcp47: bcp47 ?? languages.find((item) => item.code === code)?.bcp47 ?? 'en-IN',
      serverVoice: Boolean(serverVoices[code]) || apiKeyNotSet,
      onWaiting: ui.setPreparingVoice,
    });
  };

  const showReply = (reply) => {
    replyNo += 1;
    ui.setReply({ ...reply, id: replyNo });
    if (get().prefs.autoSpeak) speak(reply.text, reply);
  };

  // A message made on this phone (for example an error), in the screen language.
  const say = (text) => {
    const { uiLanguage } = get();
    showReply({ text, language: uiLanguage, bcp47: uiLanguage === 'hi' ? 'hi-IN' : 'en-IN' });
  };

  async function send(payload) {
    requestNo += 1;
    const no = requestNo;
    ui.setBusy(true);
    try {
      const { app, language } = get();
      const userId = app.userId ?? (await app.getUserId().catch(() => null));
      const result = await api.voiceCommand({ sessionId, userId, language, screen: currentScreen(), ...payload });
      if (no !== requestNo) return;
      if (result.sessionId) {
        sessionId = result.sessionId;
        session.set(SESSION_KEY, sessionId);
      }
      await handle(result, no);
    } catch (err) {
      if (no === requestNo) say(errorText(get().t, err));
    } finally {
      if (no === requestNo) ui.setBusy(false);
    }
  }

  async function handle(result, no) {
    const actions = result.actions ?? [];
    if (result.reply?.text) {
      const reply = { text: result.reply.text, language: result.reply.language ?? result.language, bcp47: result.reply.bcp47 };
      if (actions.some((action) => action.type === 'STOP_SPEAKING')) {
        stopSpeaking();
        replyNo += 1;
        ui.setReply({ ...reply, id: replyNo });
      } else {
        showReply(reply);
      }
    }
    await perform(actions, result.data ?? {}, no);
  }

  async function perform(actions, data, no) {
    const { navigate, app, setLanguage } = get();
    let confirm = false;
    let cancel = false;
    for (const action of actions) {
      switch (action.type) {
        case 'NAVIGATE':
          if (PATHS[action.screen]) navigate(PATHS[action.screen]);
          break;
        case 'GO_BACK':
          goBack(navigate);
          break;
        case 'SHOW_HOSPITALS':
          navigate(`/results${toQuery(action.params ?? {})}`);
          break;
        case 'OPEN_HOSPITAL':
          navigate(`/hospitals/${action.hospitalId}${toQuery({ specialty: action.specialty })}`);
          break;
        case 'SHOW_OPD':
          navigate(`/hospitals/${action.hospitalId}/opd${toQuery({ specialty: action.specialty })}`);
          break;
        case 'START_BOOKING':
          app.startBooking(action.hospitalId, { specialty: action.specialty, date: action.date, time: action.time });
          navigate(`/hospitals/${action.hospitalId}/book`);
          break;
        case 'SHOW_APPOINTMENTS':
          navigate('/appointments');
          break;
        case 'SHOW_GUIDANCE':
          navigate(`/guidance${toQuery({ specialty: action.specialty })}`);
          break;
        case 'SHOW_EMERGENCY':
          navigate('/emergency');
          break;
        case 'CHANGE_LANGUAGE':
          setLanguage(action.language);
          break;
        case 'REQUEST_LOCATION':
          locate();
          break;
        case 'CONFIRM':
          confirm = true;
          break;
        case 'CANCEL':
          cancel = true;
          break;
        default:
          // FILL_FIELD and GO_TO_STEP arrive together with the whole form in data.booking.
          break;
      }
    }
    if (data.booking) app.applyServerBooking(data.booking);
    if (no !== requestNo) return;
    const screen = currentScreen();
    if (confirm) {
      await confirmBooking();
    } else if (cancel && screen.name === 'booking' && screen.hospitalId) {
      app.resetBooking();
      navigate(`/hospitals/${screen.hospitalId}`, { replace: true });
    }
  }

  // The person agreed to share their location: find it, then continue the search they asked for.
  async function locate() {
    const startedAt = requestNo;
    ui.setLocating(true);
    let event;
    try {
      const { lat, lng } = await getPosition();
      event = { type: 'LOCATION', lat, lng };
    } catch {
      event = { type: 'LOCATION_DENIED' };
    }
    ui.setLocating(false);
    // Skip it if the person already asked for something else meanwhile.
    if (requestNo === startedAt) await send({ event });
  }

  // Books the appointment shown on the booking page, then lets the voice helper say what happens next.
  async function confirmBooking() {
    const { app, t } = get();
    const outcome = await app.confirmBooking();
    if (outcome.appointment) await send({ event: { type: 'BOOKED', appointmentId: outcome.appointment.id } });
    else if (outcome.error) say(errorText(t, outcome.error));
    return outcome;
  }

  // spokenLanguage = the language the server heard, when the text came from speech.
  const sendText = (text, { spokenLanguage = null } = {}) => {
    const clean = String(text ?? '').trim().slice(0, 500);
    if (!clean) return Promise.resolve();
    stopSpeaking();
    ui.setHeard(clean);
    return send({ text: clean, ...(spokenLanguage ? { spokenLanguage } : {}) });
  };

  const sendEvent = (event) => send({ event });

  // The "Confirm booking" button: its reply is about the button press, not about the last thing said.
  const confirmByTouch = () => {
    ui.setHeard('');
    return confirmBooking();
  };

  return { setContext, setScreen, sendText, sendEvent, speak, stopSpeaking, say, confirmBooking: confirmByTouch };
}

export function VoiceProvider({ children }) {
  const { language, uiLanguage, t, setLanguage, languages, departments } = useLanguage();
  const app = useApp();
  const navigate = useNavigate();
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [preparingVoice, setPreparingVoice] = useState(false);
  const [reply, setReply] = useState(null);
  const [heard, setHeard] = useState('');

  const [engine] = useState(() => createEngine({ setBusy, setLocating, setPreparingVoice, setReply, setHeard }));
  useEffect(() => {
    engine.setContext({
      language,
      uiLanguage,
      t,
      setLanguage,
      navigate,
      app,
      prefs: app.prefs,
      languages,
      departmentIds: departments.map((department) => department.id),
      // For example { hi: 'bulbul', as: 'gemini' }. A language not listed is read by the browser's voice.
      serverVoices: status?.serverVoices ?? {},
      // A key is empty on the server: every voice answer is then "API key not set".
      apiKeyNotSet: Boolean(status?.missingApiKeys?.length),
    });
  });

  useEffect(() => unlockAudioOnFirstTap(), []);

  const refreshStatus = useCallback(() => api.voiceStatus().then(setStatus, () => {}), []);
  useEffect(() => keepTrying(api.voiceStatus, setStatus), []);

  // The speech model downloads the first time the server starts. Check again until it is ready.
  const modelLoading = status?.speech?.state === 'loading';
  useEffect(() => {
    if (!modelLoading) return undefined;
    const timer = setInterval(refreshStatus, 5000);
    return () => clearInterval(timer);
  }, [modelLoading, refreshStatus]);

  useEffect(() => () => engine.stopSpeaking(), [engine]);

  const value = useMemo(
    () => ({
      sendText: engine.sendText,
      sendEvent: engine.sendEvent,
      setScreen: engine.setScreen,
      confirmBooking: engine.confirmBooking,
      stopSpeaking: engine.stopSpeaking,
      // speak(text, { language, bcp47 }): reads text aloud in its language.
      speak: engine.speak,
      say: engine.say,
      status,
      refreshStatus,
      busy,
      locating,
      preparingVoice,
      reply,
      heard,
    }),
    [engine, status, refreshStatus, busy, locating, preparingVoice, reply, heard],
  );

  return <VoiceContext.Provider value={value}>{children}</VoiceContext.Provider>;
}
