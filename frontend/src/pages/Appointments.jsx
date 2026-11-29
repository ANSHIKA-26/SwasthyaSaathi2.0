import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { BackButton } from '../components/BackButton.jsx';
import { RealBookingHelp } from '../components/RealBookingHelp.jsx';
import { ErrorBox, Loading } from '../components/Status.jsx';
import { useApi } from '../hooks/useApi.js';
import { useApp } from '../hooks/useApp.js';
import { useLanguage } from '../hooks/useLanguage.js';
import { useScreen, useVoice } from '../hooks/useVoice.js';
import { api } from '../services/api.js';
import { errorText } from '../translations/index.js';
import { formatDate, formatTime } from '../utils/format.js';

// `number` matches what the voice helper says ("cancel the second one").
function AppointmentCard({ appointment, number, upcoming, asking, busy, problem, onAsk, onKeep, onCancel }) {
  const { t, uiLanguage } = useLanguage();
  const { hospital, patient } = appointment;
  const cancelled = appointment.status === 'cancelled';
  const titleId = `appointment-${appointment.id}`;
  const canCancel = upcoming && !cancelled;
  const phone = appointment.realBooking?.hospitalPhone;

  return (
    <article className="card space-y-3" aria-labelledby={titleId}>
      <div className="flex items-start gap-3">
        {number && (
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand text-xl font-bold text-on-brand"
          >
            {number}
          </span>
        )}
        <div className="min-w-0 flex-1 space-y-1">
          <h3 id={titleId} className="text-xl font-bold break-words">
            {number && <span className="sr-only">{number}. </span>}
            {formatDate(appointment.date, uiLanguage)}, {formatTime(appointment.time, uiLanguage)}
          </h3>
          <p className="text-lg font-semibold">{appointment.specialtyName}</p>
          {hospital && (
            <p className="text-lg break-words">
              <Link to={`/hospitals/${hospital.id}`} className="text-brand-dark underline underline-offset-4">
                {hospital.displayName ?? hospital.name}
              </Link>
            </p>
          )}
          {appointment.departmentLocation && (
            <p className="text-base">{t('hospital.where', { place: appointment.departmentLocation })}</p>
          )}
          {patient && (
            <p className="text-base">
              {t('booking.patient')}: {[patient.name, patient.age != null && t('booking.ageValue', { age: patient.age })]
                .filter(Boolean)
                .join(', ')}
            </p>
          )}
          <p className="text-base font-semibold">{t('appointments.reference', { ref: appointment.referenceNumber })}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {cancelled ? (
          <span className="chip bg-danger-soft text-danger">{t('appointments.cancelled')}</span>
        ) : (
          <span className="chip bg-ok-soft text-ok">
            {t(appointment.isDemo ? 'appointments.saved' : 'appointments.booked')}
          </span>
        )}
        {appointment.isDemo && <span className="chip bg-warn-soft text-warn-ink">{t('appointments.demo')}</span>}
      </div>

      {problem && (
        <p role="alert" className="rounded-xl bg-danger-soft p-3 text-base font-semibold text-danger">
          {problem}
        </p>
      )}

      {canCancel && asking ? (
        <div className="space-y-3 rounded-xl border-2 border-danger p-3">
          <p className="text-lg font-semibold">{t('appointments.cancelAsk')}</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button type="button" className="btn btn-danger" onClick={onCancel} disabled={busy}>
              {busy ? t('common.loading') : t('appointments.yesCancel')}
            </button>
            <button type="button" className="btn btn-secondary" onClick={onKeep} disabled={busy}>
              {t('appointments.keep')}
            </button>
          </div>
        </div>
      ) : (
        (canCancel || (upcoming && (hospital?.directionsUrl || phone))) && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {upcoming && hospital?.directionsUrl && (
              <a href={hospital.directionsUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
                <span aria-hidden="true">🧭</span> {t('hospital.directions')}
              </a>
            )}
            {upcoming && phone && (
              <a href={`tel:${phone}`} className="btn btn-secondary">
                <span aria-hidden="true">📞</span> {t('hospital.call')}
              </a>
            )}
            {canCancel && (
              <button type="button" className="btn btn-secondary" onClick={onAsk}>
                {t('appointments.cancel')}
              </button>
            )}
          </div>
        )
      )}
    </article>
  );
}

export default function Appointments() {
  const { t, language } = useLanguage();
  const { getUserId } = useApp();
  const voice = useVoice();
  const { data, error, loading, reload } = useApi(
    async (signal) => api.myAppointments(await getUserId(), language, { signal }),
    [language],
  );
  const [askId, setAskId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [problem, setProblem] = useState(null);
  useScreen({ name: 'appointments' });

  // A voice reply (for example after a booking) may have changed the list.
  const replyId = voice.reply?.id ?? null;
  const seenReply = useRef(replyId);
  useEffect(() => {
    if (seenReply.current === replyId) return;
    seenReply.current = replyId;
    reload();
  }, [replyId, reload]);

  const cancel = async (appointment) => {
    setBusyId(appointment.id);
    setProblem(null);
    try {
      await api.cancelAppointment(appointment.id, await getUserId());
    } catch (err) {
      setProblem({ id: appointment.id, text: errorText(t, err) });
    } finally {
      setBusyId(null);
      setAskId(null);
      reload();
    }
  };

  const card = (appointment, upcoming, number) => (
    <li key={appointment.id}>
      <AppointmentCard
        appointment={appointment}
        number={number}
        upcoming={upcoming}
        asking={askId === appointment.id}
        busy={busyId === appointment.id}
        problem={problem?.id === appointment.id ? problem.text : null}
        onAsk={() => {
          setProblem(null);
          setAskId(appointment.id);
        }}
        onKeep={() => setAskId(null)}
        onCancel={() => cancel(appointment)}
      />
    </li>
  );

  const upcoming = data?.upcoming ?? [];
  const past = data?.past ?? [];

  return (
    <div className="space-y-6">
      <BackButton />
      <h1 className="page-title">{t('appointments.title')}</h1>

      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={reload} />}

      {data && (
        <>
          <section aria-labelledby="appointments-upcoming" className="space-y-3">
            <h2 id="appointments-upcoming" className="text-2xl font-bold">
              {t('appointments.upcoming')}
            </h2>
            {upcoming.length === 0 ? (
              <div className="card space-y-3">
                <p className="text-lg">{t('appointments.none')}</p>
                <Link to="/" className="btn btn-primary">
                  <span aria-hidden="true">🔍</span> {t('appointments.find')}
                </Link>
              </div>
            ) : (
              <>
                {upcoming.some((appointment) => appointment.isDemo) && <RealBookingHelp headingLevel={3} />}
                <p className="rounded-xl bg-brand-soft p-3 text-lg text-brand-dark">
                  <span aria-hidden="true">🗣️ </span>
                  {t('appointments.voiceTip')}
                </p>
                <ol className="space-y-4">{upcoming.map((appointment, i) => card(appointment, true, i + 1))}</ol>
              </>
            )}
          </section>

          {past.length > 0 && (
            <section aria-labelledby="appointments-past" className="space-y-3">
              <h2 id="appointments-past" className="text-2xl font-bold">
                {t('appointments.past')}
              </h2>
              <ul className="space-y-4">{past.map((appointment) => card(appointment, false))}</ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
