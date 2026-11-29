import { useLanguage } from '../hooks/useLanguage.js';
import { formatDate, formatTime } from '../utils/format.js';

const COLOURS = {
  open: 'bg-ok-soft text-ok',
  opens_later: 'bg-warn-soft text-warn-ink',
  closed_today: 'bg-danger-soft text-danger',
  not_today: 'bg-danger-soft text-danger',
  no_opd: 'bg-page text-muted',
};

// "OPD open now, until 1:00 pm" plus when to come next.
export function OpdStatus({ opd, label }) {
  const { t, uiLanguage } = useLanguage();
  if (!opd) return null;
  const { status, today, next } = opd;
  const time = (value) => formatTime(value, uiLanguage);

  let main = t(`opd.${status}`);
  if (status === 'open') main = t('opd.open', { time: time(today.closesAt) });
  if (status === 'opens_later') main = t('opd.opens_later', { time: time(today.opensAt) });
  const openToday = status === 'open' || status === 'opens_later';

  return (
    <div className={`rounded-xl px-3 py-2 ${COLOURS[status] ?? COLOURS.no_opd}`}>
      {label && <p className="text-sm font-semibold">{label}</p>}
      <p className="text-lg font-bold">{main}</p>
      {openToday && today?.registrationUntil && (
        <p className="text-base">{t('opd.registrationUntil', { time: time(today.registrationUntil) })}</p>
      )}
      {!openToday && next && (
        <p className="text-base">
          {t('opd.next', { day: formatDate(next.date, uiLanguage), time: time(next.opensAt) })}
        </p>
      )}
    </div>
  );
}
