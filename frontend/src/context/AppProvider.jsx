import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../hooks/useLanguage.js';
import { ApiError, api } from '../services/api.js';
import { EMPTY_FORM, STEP_FOR_ERROR, changeField, fromServerForm, nextStep, toServerForm } from '../utils/booking.js';
import { keepTrying, local } from '../utils/storage.js';
import { AppContext } from './contexts.js';

const USER_KEY = 'ss.userId';
const PREFS_KEY = 'ss.prefs';
const DEFAULT_PREFS = { fontScale: 1.25, autoSpeak: true, highContrast: false };
const EMPTY_BOOKING = Object.freeze({
  hospitalId: null,
  step: 'department',
  form: EMPTY_FORM,
  result: null,
  error: null,
  submitting: false,
});

function readPrefs() {
  let saved = null;
  try {
    saved = JSON.parse(local.get(PREFS_KEY) ?? 'null');
  } catch {
    saved = null;
  }
  const prefs = { ...DEFAULT_PREFS };
  if (saved && typeof saved === 'object') {
    if (typeof saved.fontScale === 'number' && saved.fontScale >= 1 && saved.fontScale <= 2) prefs.fontScale = saved.fontScale;
    if (typeof saved.autoSpeak === 'boolean') prefs.autoSpeak = saved.autoSpeak;
    if (typeof saved.highContrast === 'boolean') prefs.highContrast = saved.highContrast;
  }
  return prefs;
}

// No login: the phone keeps a random profile id. One shared request, so screens asking at once make one profile.
let userPromise = null;
function ensureUser(profile) {
  userPromise ??= (async () => {
    const saved = local.get(USER_KEY);
    if (saved) {
      try {
        await api.user(saved);
        return saved;
      } catch (err) {
        // 404 = the profile is gone, 400 = the saved id is broken. Other problems: try again later.
        if (![400, 404].includes(err?.status)) throw err;
      }
    }
    const user = await api.register(profile);
    local.set(USER_KEY, user.id);
    return user.id;
  })().catch((err) => {
    userPromise = null;
    throw err;
  });
  return userPromise;
}

function forgetUser() {
  local.remove(USER_KEY);
  userPromise = null;
}

export function AppProvider({ children }) {
  const { language, chosen } = useLanguage();
  const [userId, setUserId] = useState(null);
  const [prefs, setPrefs] = useState(readPrefs);
  const [booking, setBooking] = useState(EMPTY_BOOKING);
  const bookingRef = useRef(EMPTY_BOOKING);
  const profileRef = useRef(null);

  useEffect(() => {
    profileRef.current = { accessibility: prefs, ...(chosen ? { preferredLanguage: language } : {}) };
  });

  const getUserId = useCallback(async () => {
    const id = await ensureUser(profileRef.current ?? {});
    setUserId(id);
    return id;
  }, []);

  useEffect(() => keepTrying(() => ensureUser(profileRef.current ?? {}), setUserId), []);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--font-scale', String(prefs.fontScale));
    root.classList.toggle('hc', prefs.highContrast);
    local.set(PREFS_KEY, JSON.stringify(prefs));
  }, [prefs]);

  // Save settings to the profile too (a moment after the last change). The first run is the profile we just loaded.
  const firstSave = useRef(true);
  useEffect(() => {
    if (!userId) return undefined;
    if (firstSave.current) {
      firstSave.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      api
        .savePreferences(userId, { accessibility: prefs, ...(chosen ? { preferredLanguage: language } : {}) })
        .catch(() => {});
    }, 800);
    return () => clearTimeout(timer);
  }, [userId, prefs, language, chosen]);

  const updatePrefs = useCallback((change) => setPrefs((old) => ({ ...old, ...change })), []);

  // The ref always has the newest booking, so voice replies that arrive quickly build on each other.
  const updateBooking = useCallback((change) => {
    const old = bookingRef.current;
    const next = typeof change === 'function' ? change(old) : { ...old, ...change };
    bookingRef.current = next;
    setBooking(next);
    return next;
  }, []);

  const getBooking = useCallback(() => bookingRef.current, []);

  const startBooking = useCallback(
    (hospitalId, preset = {}) => {
      let form = EMPTY_FORM;
      for (const field of ['specialty', 'date', 'time']) {
        if (preset[field]) form = changeField(form, field, preset[field]);
      }
      updateBooking({ ...EMPTY_BOOKING, hospitalId, form, step: nextStep(form) });
    },
    [updateBooking],
  );

  const setBookingField = useCallback(
    (field, value, { advance = true } = {}) => {
      updateBooking((old) => {
        const form = changeField(old.form, field, value);
        return { ...old, form, error: null, step: advance ? nextStep(form) : old.step };
      });
    },
    [updateBooking],
  );

  const goToStep = useCallback((step) => updateBooking({ step, error: null }), [updateBooking]);

  // The voice helper sends back the whole form after each answer.
  const applyServerBooking = useCallback(
    (data) => {
      if (!data?.hospitalId) return;
      updateBooking((old) => {
        const form = fromServerForm(data.form);
        // The server never keeps phone numbers, so keep the one typed on this phone.
        if (!form.phone && old.hospitalId === data.hospitalId) form.phone = old.form.phone;
        return { ...old, hospitalId: data.hospitalId, form, step: data.step ?? nextStep(form), error: null, result: null };
      });
    },
    [updateBooking],
  );

  const confirmBooking = useCallback(async () => {
    const current = bookingRef.current;
    if (current.submitting) return { busy: true };
    const { hospitalId, form } = current;
    if (!hospitalId || nextStep(form) !== 'review') {
      const error = new ApiError('Some details are missing.', { status: 400, code: 'INCOMPLETE' });
      updateBooking({ error, step: nextStep(form) });
      return { error };
    }

    updateBooking({ submitting: true, error: null });
    const values = toServerForm(form);
    const body = (id) => ({
      userId: id,
      hospitalId,
      specialty: values.specialty,
      date: values.date,
      time: values.time,
      patient: { name: values.name, age: values.age, ...(values.phone ? { phone: values.phone } : {}) },
      language,
    });
    try {
      let appointment;
      try {
        appointment = await api.book(body(await getUserId()));
      } catch (err) {
        if (err?.code !== 'USER_NOT_FOUND') throw err;
        forgetUser();
        appointment = await api.book(body(await getUserId()));
      }
      updateBooking({ submitting: false, error: null, result: appointment });
      return { appointment };
    } catch (error) {
      const step = STEP_FOR_ERROR[error?.code];
      updateBooking((old) => {
        let next = old.form;
        if (step === 'department') next = { ...next, specialty: null, date: null, time: null };
        if (step === 'date') next = { ...next, date: null, time: null };
        if (step === 'time') next = { ...next, time: null };
        return { ...old, submitting: false, error, form: next, step: step ?? old.step };
      });
      return { error };
    }
  }, [getUserId, language, updateBooking]);

  const resetBooking = useCallback(() => updateBooking(EMPTY_BOOKING), [updateBooking]);

  const value = useMemo(
    () => ({
      userId,
      getUserId,
      prefs,
      updatePrefs,
      booking,
      getBooking,
      startBooking,
      setBookingField,
      goToStep,
      applyServerBooking,
      confirmBooking,
      resetBooking,
    }),
    [
      userId,
      getUserId,
      prefs,
      updatePrefs,
      booking,
      getBooking,
      startBooking,
      setBookingField,
      goToStep,
      applyServerBooking,
      confirmBooking,
      resetBooking,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
