import { Link, useParams, useSearchParams } from 'react-router';
import { BackButton } from '../components/BackButton.jsx';
import { OpdStatus } from '../components/OpdStatus.jsx';
import { SampleNotice } from '../components/SampleNotice.jsx';
import { ErrorBox, Loading } from '../components/Status.jsx';
import { WeeklyTable } from '../components/WeeklyTable.jsx';
import { useApi } from '../hooks/useApi.js';
import { useLanguage } from '../hooks/useLanguage.js';
import { useScreen } from '../hooks/useVoice.js';
import { api, toQuery } from '../services/api.js';
import { telHref } from '../utils/format.js';

export default function Opd() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const specialty = searchParams.get('specialty') || undefined;
  const { t, language, departmentName } = useLanguage();
  const { data, error, loading, reload } = useApi(
    (signal) => api.opd(id, { specialty, lang: language }, { signal }),
    [id, specialty, language],
  );
  useScreen({ name: 'opd', hospitalId: data?.hospital?.id, specialty });

  const hospitalId = data?.hospital?.id ?? id;
  const allLink = (
    <Link to={`/hospitals/${hospitalId}/opd`} replace className="btn btn-secondary">
      {t('opd.showAll')}
    </Link>
  );
  // This hospital has no OPD for the department in the link.
  const missingDepartment = Boolean(specialty) && error?.status === 404;

  return (
    <div className="space-y-4">
      <BackButton />
      <div>
        <h1 className="page-title">{t('opd.title')}</h1>
        {data?.hospital && (
          <p className="mt-1 text-xl font-semibold break-words">
            <Link
              to={`/hospitals/${data.hospital.id}${toQuery({ specialty })}`}
              className="text-brand-dark underline underline-offset-4"
            >
              {data.hospital.displayName}
            </Link>
          </p>
        )}
      </div>

      {loading && !data && <Loading />}
      {error &&
        (missingDepartment ? (
          <div className="card space-y-3">
            <p role="alert" className="text-lg font-semibold">
              {t('opd.noDepartment', { department: departmentName(specialty) })}
            </p>
            {allLink}
          </div>
        ) : (
          <ErrorBox error={error} onRetry={reload} />
        ))}

      {data && data.opdKnown === false && (
        // A real hospital from the map: we do not know its OPD timings, so send people to the phone or the hospital.
        <div className="space-y-4">
          <p className="rounded-xl bg-warn-soft p-3 text-lg text-warn-ink">
            <span aria-hidden="true">🕘 </span>
            {t('opd.unknown')}
          </p>
          {data.hospital.openingHours && (
            <p className="text-lg break-words">
              <span className="font-semibold">{t('hospital.openingHours')}:</span> {data.hospital.openingHours}
            </p>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {data.hospital.phone && (
              <a href={telHref(data.hospital.phone)} className="btn btn-primary">
                <span aria-hidden="true">📞</span> {t('hospital.call')}
              </a>
            )}
            <Link to={`/hospitals/${hospitalId}`} className="btn btn-secondary">
              {t('hospital.details')}
            </Link>
          </div>
        </div>
      )}

      {data && data.opdKnown !== false && (
        <>
          {data.hospital?.isSample && <SampleNotice />}
          <p className="rounded-xl bg-warn-soft p-3 text-lg text-warn-ink">{t('opd.tip')}</p>

          {data.opd.length === 0 && <p className="text-lg">{t('opd.no_opd')}</p>}
          <ul className="space-y-4">
            {data.opd.map((entry) => {
              const name = entry.specialtyName ?? departmentName(entry.specialty);
              const titleId = `opd-${entry.specialty}`;
              return (
                <li key={entry.specialty}>
                  <article className="card space-y-3" aria-labelledby={titleId}>
                    <h2 id={titleId} className="flex items-center gap-2 text-2xl font-bold break-words">
                      {entry.icon && <span aria-hidden="true">{entry.icon}</span>}
                      {name}
                    </h2>
                    {entry.location && <p className="text-lg">{t('hospital.where', { place: entry.location })}</p>}
                    <OpdStatus opd={entry} />
                    {entry.status !== 'no_opd' && (
                      <div className="overflow-x-auto">
                        <WeeklyTable opd={entry} />
                      </div>
                    )}
                    {entry.status !== 'no_opd' && (
                      <Link
                        to={`/hospitals/${hospitalId}/book${toQuery({ specialty: entry.specialty })}`}
                        className="btn btn-primary"
                      >
                        <span aria-hidden="true">📅</span> {t('hospital.book')}
                      </Link>
                    )}
                  </article>
                </li>
              );
            })}
          </ul>

          {specialty && allLink}
        </>
      )}
    </div>
  );
}
