import { Link } from 'react-router';
import { useLanguage } from '../hooks/useLanguage.js';
import { toQuery } from '../services/api.js';
import { formatKm, telHref } from '../utils/format.js';
import { OpdStatus } from './OpdStatus.jsx';

// One hospital in the search results. `number` matches the pin on the map ("open the second one").
// Real hospitals (from OpenStreetMap) cannot be booked here and have no OPD timings, so they get a call button instead.
export function HospitalCard({ hospital, number, specialty }) {
  const { t, departmentName } = useLanguage();
  const query = toQuery({ specialty });
  const address = [hospital.address?.locality, hospital.address?.city, hospital.address?.pincode].filter(Boolean).join(', ');
  const opd = hospital.opdToday;
  const titleId = `hospital-${hospital.id}`;
  const real = hospital.source === 'openstreetmap';
  const asked = specialty ? departmentName(specialty) : null;
  const listedChip = Boolean(real && asked && hospital.specialtyListed === true);
  const notListedChip = Boolean(asked && hospital.specialtyListed === false);
  const showChips = hospital.emergency24x7 || hospital.isSample || real || notListedChip;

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
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-2xl font-bold">
            <Link to={`/hospitals/${hospital.id}${query}`} className="text-brand-dark underline-offset-4 hover:underline">
              {number && <span className="sr-only">{number}. </span>}
              {hospital.displayName}
            </Link>
          </h2>
          <p className="text-base text-muted">
            {t(`category.${hospital.category}`)}
            {hospital.distanceKm != null && ` · ${t('common.km', { km: formatKm(hospital.distanceKm) })}`}
          </p>
          <p className="text-base">{address}</p>
        </div>
      </div>

      {opd && (
        <OpdStatus opd={opd} label={t('hospital.opdFor', { department: opd.specialtyName ?? departmentName(opd.specialty) })} />
      )}
      {real && !opd && (
        <p className="text-lg font-semibold">
          <span aria-hidden="true">🕘 </span>
          {t('hospital.opdUnknown')}
        </p>
      )}

      {showChips && (
        <div className="flex flex-wrap gap-2">
          {hospital.emergency24x7 && (
            <span className="chip bg-danger-soft text-danger">
              <span aria-hidden="true">🚑</span> {t('hospital.emergency24')}
            </span>
          )}
          {hospital.isSample && <span className="chip bg-warn-soft text-warn-ink">{t('common.sampleData')}</span>}
          {real && (
            <span className="chip bg-brand-soft text-brand-dark">
              <span aria-hidden="true">🗺️</span> {t('hospital.real')}
            </span>
          )}
          {listedChip && <span className="chip bg-ok-soft text-ok">{t('hospital.listed', { department: asked })}</span>}
          {notListedChip && (
            <span className="chip bg-warn-soft text-warn-ink">{t('hospital.notListed', { department: asked })}</span>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Link to={`/hospitals/${hospital.id}${query}`} className="btn btn-secondary">
          {t('hospital.details')}
        </Link>
        {hospital.bookable !== false && (
          <Link to={`/hospitals/${hospital.id}/book${query}`} className="btn btn-primary">
            {t('hospital.book')}
          </Link>
        )}
        <a href={hospital.directionsUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
          <span aria-hidden="true">🧭</span> {t('hospital.directions')}
        </a>
        {hospital.phone && (
          <a href={telHref(hospital.phone)} className={`btn ${real ? 'btn-primary' : 'btn-secondary'}`}>
            <span aria-hidden="true">📞</span> {t('hospital.call')}
          </a>
        )}
      </div>
    </article>
  );
}
