import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { BackButton } from '../components/BackButton.jsx';
import { RealBookingHelp } from '../components/RealBookingHelp.jsx';
import { SampleNotice } from '../components/SampleNotice.jsx';
import { ErrorBox, Loading } from '../components/Status.jsx';
import { useApi } from '../hooks/useApi.js';
import { useApp } from '../hooks/useApp.js';
import { useLanguage } from '../hooks/useLanguage.js';
import { useScreen, useVoice } from '../hooks/useVoice.js';
import { api, toQuery } from '../services/api.js';
import { BOOKING_STEPS, detailProblems, nextStep } from '../utils/booking.js';
import { formatDate, formatTime } from '../utils/format.js';

const QUESTION = {
  department: 'booking.askDepartment',
  date: 'booking.askDate',
  time: 'booking.askTime',
  details: 'booking.askDetails',
  review: 'booking.askReview',
};

// The departments this hospital books, in the hospital's own order ("the second one" counts in this order).
function bookableDepartments(hospital, known, departmentName) {
  return (hospital.specialties ?? []).map((specialty) => {
    const department = hospital.departments?.find((item) => item.specialty === specialty);
    const general = known.find((item) => item.id === specialty);
    return {
      specialty,
      name: department?.name ?? general?.name ?? departmentName(specialty),
      icon: department?.icon ?? general?.icon ?? '🏥',
    };
  });
}

// One big numbered answer button. The number is what people say: "the first one".
function Choice({ number, selected, onClick, children }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`card flex min-h-16 w-full items-center gap-3 text-left ${
        selected ? 'border-4 border-brand bg-brand-soft' : 'hover:border-brand'
      }`}
    >
      <span
        aria-hidden="true"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand text-lg font-bold text-on-brand"
      >
        {number}
      </span>
      <span className="min-w-0 flex-1 break-words">{children}</span>
    </button>
  );
}

// What has been chosen so far, each with a "Change" button.
function Summary({ rows, onChange }) {
  const { t } = useLanguage();
  return (
    <dl className="card divide-y divide-line p-0">
      {rows.map((row) => (
        <div key={row.label} className="px-4 py-3">
          <dt className="text-base font-semibold text-muted">{row.label}</dt>
          <dd className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 text-lg font-semibold break-words">{row.value}</span>
            {row.step && onChange && (
              <button
                type="button"
                className="btn btn-secondary min-h-12 px-4 py-2 text-base"
                aria-label={`${t('common.change')}: ${row.label}`}
                onClick={() => onChange(row.step)}
              >
                {t('common.change')}
              </button>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function DepartmentStep({ departments, selected, onPick }) {
  const { t } = useLanguage();
  if (!departments.length) return <p className="text-lg">{t('booking.noDepartments')}</p>;
  return (
    <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {departments.map((department, index) => (
        <li key={department.specialty}>
          <Choice number={index + 1} selected={selected === department.specialty} onClick={() => onPick(department.specialty)}>
            <span className="flex items-center gap-2 text-xl font-semibold">
              <span aria-hidden="true">{department.icon}</span>
              {department.name}
            </span>
          </Choice>
        </li>
      ))}
    </ol>
  );
}

function DateStep({ slots, selected, onPick }) {
  const { t, uiLanguage } = useLanguage();
  if (slots.error) return <ErrorBox error={slots.error} onRetry={slots.reload} />;
  if (!slots.data) return <Loading />;
  const dates = slots.data.dates ?? [];
  if (!dates.length) return <p className="text-lg">{t('booking.noDates')}</p>;
  const time = (value) => formatTime(value, uiLanguage);
  return (
    <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {dates.map((day, index) => (
        <li key={day.date}>
          <Choice number={index + 1} selected={selected === day.date} onClick={() => onPick(day.date)}>
            <span className="block text-xl font-semibold">{formatDate(day.date, uiLanguage)}</span>
            <span className="block text-base text-muted">{t('opd.range', { from: time(day.opensAt), to: time(day.closesAt) })}</span>
          </Choice>
        </li>
      ))}
    </ol>
  );
}

function TimeStep({ slots, selected, onPick, onChangeDay }) {
  const { t, uiLanguage } = useLanguage();
  if (slots.error) return <ErrorBox error={slots.error} onRetry={slots.reload} />;
  if (!slots.data) return <Loading />;
  const free = (slots.data.slots ?? []).filter((slot) => slot.available);
  if (!free.length) {
    return (
      <div className="space-y-3">
        <p className="text-lg">{t('booking.noTimes')}</p>
        <button type="button" className="btn btn-secondary" onClick={onChangeDay}>
          {t('common.change')}: {t('booking.date')}
        </button>
      </div>
    );
  }
  return (
    <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {free.map((slot, index) => (
        <li key={slot.time}>
          <Choice number={index + 1} selected={selected === slot.time} onClick={() => onPick(slot.time)}>
            <span className="block text-xl font-semibold">{formatTime(slot.time, uiLanguage)}</span>
            <span className="block text-base text-muted">{t('booking.placesLeft', { count: slot.remaining })}</span>
          </Choice>
        </li>
      ))}
    </ol>
  );
}

function Field({ id, label, hint, problem, ...input }) {
  const { t } = useLanguage();
  const describedBy = [hint && `${id}-hint`, problem && `${id}-error`].filter(Boolean).join(' ');
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <input
        id={id}
        className="input"
        aria-invalid={Boolean(problem)}
        aria-describedby={describedBy || undefined}
        {...input}
      />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-base text-muted">
          {hint}
        </p>
      )}
      {problem && (
        <p id={`${id}-error`} className="mt-1 text-base font-semibold text-danger">
          {t(problem)}
        </p>
      )}
    </div>
  );
}

const DETAIL_FIELDS = ['name', 'age', 'phone'];

function DetailsStep({ form, onField, onNext }) {
  const { t } = useLanguage();
  const [problems, setProblems] = useState({});

  const change = (field) => (event) => {
    onField(field, event.target.value);
    if (problems[field]) setProblems((old) => ({ ...old, [field]: undefined }));
  };

  const submit = (event) => {
    event.preventDefault();
    const found = detailProblems(form);
    setProblems(found);
    const first = DETAIL_FIELDS.find((field) => found[field]);
    if (first) document.getElementById(`booking-${first}`)?.focus();
    else onNext();
  };

  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      <Field
        id="booking-name"
        label={t('booking.name')}
        problem={problems.name}
        value={form.name}
        onChange={change('name')}
        autoComplete="name"
        maxLength={80}
        dir="auto"
      />
      <Field
        id="booking-age"
        label={t('booking.age')}
        problem={problems.age}
        value={form.age}
        onChange={change('age')}
        inputMode="numeric"
        autoComplete="off"
        maxLength={3}
      />
      <Field
        id="booking-phone"
        label={t('booking.phone')}
        hint={t('booking.phoneHint')}
        problem={problems.phone}
        value={form.phone}
        onChange={change('phone')}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        maxLength={16}
      />
      <button type="submit" className="btn btn-primary w-full sm:w-auto">
        {t('common.next')} <span aria-hidden="true">→</span>
      </button>
    </form>
  );
}

function Done({ result, hospital, headingRef, onAnother }) {
  const { t, uiLanguage } = useLanguage();
  const place = result.hospital ?? hospital;
  // Every booking in this app is a demo: the hospital does not receive it.
  const demo = result.isDemo !== false;
  const rows = [
    { label: t('booking.hospital'), value: place.displayName ?? place.name },
    { label: t('booking.department'), value: result.specialtyName },
    { label: t('booking.date'), value: formatDate(result.date, uiLanguage) },
    { label: t('booking.time'), value: formatTime(result.time, uiLanguage) },
    {
      label: t('booking.patient'),
      value: [result.patient?.name, result.patient?.age != null && t('booking.ageValue', { age: result.patient.age })]
        .filter(Boolean)
        .join(', '),
    },
  ];
  if (result.patient?.phone) rows.push({ label: t('booking.mobile'), value: result.patient.phone });

  return (
    <section aria-labelledby="booking-done" className="space-y-4">
      <div className="space-y-3 rounded-2xl border-2 border-ok bg-ok-soft p-4">
        <h2 id="booking-done" ref={headingRef} tabIndex={-1} className="text-2xl font-bold text-ok focus:outline-none">
          <span aria-hidden="true">✅ </span>
          {t(demo ? 'booking.doneDemo' : 'booking.done')}
        </h2>
        <div>
          <p className="text-lg font-semibold">{t(demo ? 'booking.referenceDemo' : 'booking.reference')}</p>
          <p className="font-mono text-4xl font-bold tracking-wider break-all">{result.referenceNumber}</p>
        </div>
        {!demo && <p className="text-lg">{t('booking.showAtCounter')}</p>}
      </div>

      {demo && <RealBookingHelp realBooking={result.realBooking} headingLevel={3} />}

      <Summary rows={rows} />

      {result.departmentLocation && (
        <p className="text-lg font-semibold">{t('booking.goTo', { place: result.departmentLocation })}</p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {place.directionsUrl && (
          <a href={place.directionsUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
            <span aria-hidden="true">🧭</span> {t('hospital.directions')}
          </a>
        )}
        <Link to="/appointments" className="btn btn-primary">
          <span aria-hidden="true">📅</span> {t('booking.myAppointments')}
        </Link>
        <Link to={`/guidance${toQuery({ specialty: result.specialty })}`} className="btn btn-secondary">
          <span aria-hidden="true">📋</span> {t('booking.tips')}
        </Link>
        <button type="button" className="btn btn-secondary" onClick={onAnother}>
          {t('booking.another')}
        </button>
      </div>
    </section>
  );
}

export default function Booking() {
  const { id: routeId } = useParams();
  const [searchParams] = useSearchParams();
  const preset = searchParams.get('specialty') || null;
  const navigate = useNavigate();
  const { t, language, uiLanguage, departments, departmentName } = useLanguage();
  const { booking, getBooking, startBooking, setBookingField, goToStep, resetBooking } = useApp();
  const voice = useVoice();

  const hospital = useApi((signal) => api.hospital(routeId, language, { signal }), [routeId, language]);
  const data = hospital.data;
  // Real hospitals from the map cannot be booked in this app (the server says no too), so this page only explains how.
  const blocked = data?.bookable === false;
  const { form, result } = booking;
  const ready = Boolean(data) && !blocked && booking.hospitalId === data.id;
  const done = ready && Boolean(result);

  // Never show a step whose earlier answers are missing.
  let step = null;
  if (ready && !result) {
    const needed = nextStep(form);
    const tooFar = BOOKING_STEPS.indexOf(booking.step) > BOOKING_STEPS.indexOf(needed);
    step = !BOOKING_STEPS.includes(booking.step) || tooFar ? needed : booking.step;
  }

  // Days for the "day" step, free times for the "time" step.
  const slotRequest =
    (step === 'date' || step === 'time') && form.specialty
      ? { hospitalId: data.id, specialty: form.specialty, ...(step === 'time' ? { date: form.date } : {}) }
      : null;
  const slots = useApi(
    (signal) => (slotRequest ? api.slots({ ...slotRequest, lang: language }, { signal }) : Promise.resolve(null)),
    [slotRequest, language],
  );

  const bookable = data ? bookableDepartments(data, departments, departmentName) : [];
  const freeTimes = (slots.data?.slots ?? []).filter((slot) => slot.available);
  let options;
  if (step === 'department') options = bookable.map((department) => department.specialty);
  else if (step === 'date' && slots.data?.dates) options = slots.data.dates.map((day) => day.date);
  else if (step === 'time' && slots.data?.slots) options = freeTimes.map((slot) => slot.time);

  useScreen(
    blocked
      ? { name: 'hospital', hospitalId: data.id }
      : {
          name: 'booking',
          hospitalId: data?.id,
          step: step ?? undefined,
          specialty: (ready && form.specialty) || undefined,
          options,
          awaiting: step === 'review' ? 'confirm' : undefined,
        },
  );

  // Start a new booking unless this one is already in progress (for example, started by voice).
  const startedFor = useRef(null);
  useEffect(() => {
    if (!data || data.bookable === false) return;
    const key = `${routeId}|${preset ?? ''}`;
    if (startedFor.current === key) return;
    startedFor.current = key;
    const current = getBooking();
    const specialty = preset && data.specialties?.includes(preset) ? preset : null;
    if (current.hospitalId !== data.id || current.result || (specialty && specialty !== current.form.specialty)) {
      startBooking(data.id, { specialty });
    }
  }, [data, routeId, preset, getBooking, startBooking]);

  // A finished booking is forgotten when the person leaves this page.
  useEffect(
    () => () => {
      if (getBooking().result) resetBooking();
    },
    [getBooking, resetBooking],
  );

  // When the question changes after a tap on this page, move to it (screen readers read it out).
  const pageRef = useRef(null);
  const headingRef = useRef(null);
  const view = done ? 'done' : step;
  const lastView = useRef(null);
  useEffect(() => {
    if (!view) return;
    const previous = lastView.current;
    lastView.current = view;
    if (previous === null || previous === view) return;
    const active = document.activeElement;
    if (!active || active === document.body || pageRef.current?.contains(active)) headingRef.current?.focus();
  }, [view]);

  const departmentLabel = form.specialty
    ? (bookable.find((department) => department.specialty === form.specialty)?.name ?? departmentName(form.specialty))
    : '';
  const rows = [
    { step: 'department', label: t('booking.department'), value: departmentLabel },
    { step: 'date', label: t('booking.date'), value: formatDate(form.date, uiLanguage) },
    { step: 'time', label: t('booking.time'), value: formatTime(form.time, uiLanguage) },
    {
      step: 'details',
      label: t('booking.patient'),
      value: `${form.name.trim()}, ${t('booking.ageValue', { age: form.age.trim() })}`,
    },
  ];
  if (form.phone.trim()) rows.push({ step: 'details', label: t('booking.mobile'), value: form.phone.trim() });
  const stepIndex = step ? BOOKING_STEPS.indexOf(step) : -1;
  const answered = rows.filter((row) => BOOKING_STEPS.indexOf(row.step) < stepIndex);

  const cancel = () => {
    resetBooking();
    navigate(`/hospitals/${data.id}`, { replace: true });
  };

  return (
    <div ref={pageRef} className="space-y-4">
      <BackButton />
      <div>
        <h1 className="page-title">{t('booking.title')}</h1>
        {data && <p className="mt-1 text-xl font-semibold break-words">{data.displayName}</p>}
      </div>

      {blocked && (
        <>
          <RealBookingHelp variant="real" realBooking={data.realBooking} />
          <Link to={`/hospitals/${data.id}`} replace className="btn btn-secondary">
            {t('hospital.details')}
          </Link>
        </>
      )}

      {data && !blocked && (
        <p className="rounded-xl border-2 border-warn-ink bg-warn-soft p-3 text-lg font-semibold text-warn-ink">
          <span aria-hidden="true">ℹ️ </span>
          {t('booking.demo')}
        </p>
      )}
      {data?.isSample && <SampleNotice />}

      {hospital.error && <ErrorBox error={hospital.error} onRetry={hospital.reload} />}
      {!hospital.error && !ready && !blocked && <Loading />}

      {done && <Done result={result} hospital={data} headingRef={headingRef} onAnother={() => startBooking(data.id)} />}

      {step && (
        <>
          <div className="space-y-2">
            <p className="text-lg font-semibold">
              {t('booking.stepOf', { n: stepIndex + 1, total: BOOKING_STEPS.length })}: {t(`booking.step.${step}`)}
            </p>
            <div aria-hidden="true" className="flex gap-1">
              {BOOKING_STEPS.map((name, index) => (
                <span key={name} className={`h-2 flex-1 rounded-full ${index <= stepIndex ? 'bg-brand' : 'bg-line'}`} />
              ))}
            </div>
          </div>

          {step !== 'review' && answered.length > 0 && <Summary rows={answered} onChange={goToStep} />}

          <section aria-labelledby="booking-question" className="space-y-4">
            <h2 id="booking-question" ref={headingRef} tabIndex={-1} className="text-2xl font-bold focus:outline-none">
              {t(QUESTION[step])}
            </h2>

            {booking.error && <ErrorBox error={booking.error} />}

            {step === 'department' && (
              <DepartmentStep
                departments={bookable}
                selected={form.specialty}
                onPick={(value) => setBookingField('specialty', value)}
              />
            )}
            {step === 'date' && (
              <DateStep slots={slots} selected={form.date} onPick={(value) => setBookingField('date', value)} />
            )}
            {step === 'time' && (
              <TimeStep
                slots={slots}
                selected={form.time}
                onPick={(value) => setBookingField('time', value)}
                onChangeDay={() => goToStep('date')}
              />
            )}
            {step === 'details' && (
              <DetailsStep
                form={form}
                onField={(field, value) => setBookingField(field, value, { advance: false })}
                onNext={() => goToStep(nextStep(form))}
              />
            )}
            {step === 'review' && (
              <div className="space-y-4">
                <Summary rows={[{ label: t('booking.hospital'), value: data.displayName }, ...rows]} onChange={goToStep} />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    className="btn btn-primary text-xl"
                    onClick={() => voice.confirmBooking()}
                    disabled={booking.submitting}
                  >
                    {booking.submitting ? (
                      t('booking.confirming')
                    ) : (
                      <>
                        <span aria-hidden="true">✔</span> {t('booking.confirm')}
                      </>
                    )}
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={cancel} disabled={booking.submitting}>
                    {t('booking.cancel')}
                  </button>
                </div>
                <p role="status" className="sr-only">
                  {booking.submitting ? t('booking.confirming') : ''}
                </p>
              </div>
            )}
          </section>

          <p className="rounded-xl bg-brand-soft p-3 text-lg text-brand-dark">
            <span aria-hidden="true">🗣️ </span>
            {step === 'review' ? t('booking.sayYes') : t('booking.voiceTip')}
          </p>
        </>
      )}
    </div>
  );
}
