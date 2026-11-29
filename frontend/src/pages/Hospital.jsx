import { Link, useParams, useSearchParams } from 'react-router';
import { BackButton } from '../components/BackButton.jsx';
import { OpdStatus } from '../components/OpdStatus.jsx';
import { RealBookingHelp } from '../components/RealBookingHelp.jsx';
import { OSM_COPYRIGHT_URL, RealDataNotice } from '../components/RealDataNotice.jsx';
import { SampleNotice } from '../components/SampleNotice.jsx';
import { ErrorBox, Loading } from '../components/Status.jsx';
import { useApi } from '../hooks/useApi.js';
import { useLanguage } from '../hooks/useLanguage.js';
import { useScreen } from '../hooks/useVoice.js';
import { api, toQuery } from '../services/api.js';
import { formatDate, telHref } from '../utils/format.js';

const prettify = (id) => String(id).replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

function SourceNote({ hospital }) {
  const { t, uiLanguage } = useLanguage();
  const { status, source, lastVerifiedAt } = hospital.verification ?? {};
  const real = hospital.source === 'openstreetmap';
  let text = t('hospital.unverified');
  if (real) text = t('hospital.fromOsm');
  else if (hospital.isSample || status === 'sample') text = t('hospital.sample');
  else if (status === 'verified' && lastVerifiedAt) {
    text = t('hospital.verified', { date: formatDate(String(lastVerifiedAt).slice(0, 10), uiLanguage, { year: true }) });
  }
  const showSource = !real && source && source !== 'sample';

  return (
    <section aria-labelledby="hospital-source" className="space-y-1">
      <h2 id="hospital-source" className="text-xl font-bold">
        {t('hospital.source')}
      </h2>
      <p className="text-base">{text}</p>
      {real && (
        <p className="text-base">
          <a href={OSM_COPYRIGHT_URL} target="_blank" rel="noopener noreferrer" className="text-brand-dark underline">
            {t('common.osmCredit')}
          </a>
        </p>
      )}
      {showSource &&
        (/^https?:\/\//i.test(source) ? (
          <p className="text-base break-words">
            <a href={source} target="_blank" rel="noopener noreferrer" className="text-brand-dark underline">
              {source}
            </a>
          </p>
        ) : (
          <p className="text-base break-words text-muted">{source}</p>
        ))}
    </section>
  );
}

export default function Hospital() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const { t, language, departmentName } = useLanguage();
  const { data, error, loading, reload } = useApi((signal) => api.hospital(id, language, { signal }), [id, language]);

  const departments = data?.departments ?? [];
  const wanted = searchParams.get('specialty');
  // The department the person asked for, else General medicine, else the first one.
  const chosen = departments.find((department) => department.specialty === wanted);
  const focus =
    chosen ?? departments.find((department) => department.specialty === 'general_medicine') ?? departments[0] ?? null;
  // Only a department the person really asked for is passed on to booking and to the voice helper.
  const askedFor = chosen?.specialty;
  useScreen({ name: 'hospital', hospitalId: data?.id, specialty: askedFor });

  if (!data) {
    return (
      <div className="space-y-4">
        <BackButton />
        <h1 className="page-title">{t('hospital.details')}</h1>
        {loading && <Loading />}
        {error && <ErrorBox error={error} onRetry={reload} />}
      </div>
    );
  }

  const address = [data.address?.line, data.address?.locality, data.address?.city, data.address?.state, data.address?.pincode]
    .filter(Boolean)
    .join(', ');
  const categoryKey = `category.${data.category}`;
  const focusOpd = focus?.opd ?? data.opdToday;
  const focusName = focus?.name ?? focusOpd?.specialtyName ?? (focusOpd?.specialty ? departmentName(focusOpd.specialty) : null);
  const facilityName = (facility) => (t.has(`facility.${facility}`) ? t(`facility.${facility}`) : prettify(facility));
  // A real hospital from the map: no departments or OPD timings from us, and it cannot be booked in this app.
  const real = data.source === 'openstreetmap';
  const mapDepartments = real ? (data.specialties ?? []) : [];
  const wantedNotListed = real && wanted && !mapDepartments.includes(wanted) ? departmentName(wanted) : null;

  return (
    <div className="space-y-6">
      <BackButton />

      <div className="space-y-2">
        <h1 className="page-title break-words">{data.displayName}</h1>
        {t.has(categoryKey) && <p className="text-lg text-muted">{t(categoryKey)}</p>}
        {(data.emergency24x7 || data.isSample || real) && (
          <div className="flex flex-wrap gap-2">
            {data.emergency24x7 && (
              <span className="chip bg-danger-soft text-danger">
                <span aria-hidden="true">🚑</span> {t('hospital.emergency24')}
              </span>
            )}
            {data.isSample && <span className="chip bg-warn-soft text-warn-ink">{t('common.sampleData')}</span>}
            {real && (
              <span className="chip bg-brand-soft text-brand-dark">
                <span aria-hidden="true">🗺️</span> {t('hospital.real')}
              </span>
            )}
            {wantedNotListed && (
              <span className="chip bg-warn-soft text-warn-ink">{t('hospital.notListed', { department: wantedNotListed })}</span>
            )}
          </div>
        )}
      </div>

      {data.isSample && <SampleNotice />}
      {real && <RealDataNotice count={1} />}

      <dl className="card space-y-3">
        <div>
          <dt className="text-base font-semibold text-muted">{t('hospital.address')}</dt>
          <dd className="text-lg break-words">{address}</dd>
        </div>
        {data.phone && (
          <div>
            <dt className="text-base font-semibold text-muted">{t('hospital.phone')}</dt>
            <dd className="text-lg">
              <a href={telHref(data.phone)} className="font-semibold text-brand-dark underline">
                {data.phone}
              </a>
            </dd>
          </div>
        )}
        {data.openingHours && (
          <div>
            <dt className="text-base font-semibold text-muted">{t('hospital.openingHours')}</dt>
            <dd className="text-lg break-words">{data.openingHours}</dd>
          </div>
        )}
        {data.website && (
          <div>
            <dt className="text-base font-semibold text-muted">{t('hospital.website')}</dt>
            <dd className="text-lg break-all">
              <a href={data.website} target="_blank" rel="noopener noreferrer" className="text-brand-dark underline">
                {data.website}
              </a>
            </dd>
          </div>
        )}
      </dl>

      {real && (
        <p className="rounded-xl bg-warn-soft p-3 text-lg text-warn-ink">
          <span aria-hidden="true">🕘 </span>
          {t(mapDepartments.length > 0 ? 'opd.unknown' : 'hospital.realNoDetails')}
        </p>
      )}

      {focusOpd && (
        <div className="space-y-2">
          <OpdStatus opd={focusOpd} label={focusName ? t('hospital.opdFor', { department: focusName }) : undefined} />
          {focus?.location && <p className="text-lg">{t('hospital.where', { place: focus.location })}</p>}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {departments.length > 0 && (
          <Link to={`/hospitals/${data.id}/book${toQuery({ specialty: askedFor })}`} className="btn btn-primary">
            <span aria-hidden="true">📅</span> {t('hospital.book')}
          </Link>
        )}
        {real && data.phone && (
          <a href={telHref(data.phone)} className="btn btn-primary">
            <span aria-hidden="true">📞</span> {t('hospital.call')}
          </a>
        )}
        <a href={data.directionsUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
          <span aria-hidden="true">🧭</span> {t('hospital.directions')}
        </a>
        {!real && data.phone && (
          <a href={telHref(data.phone)} className="btn btn-secondary">
            <span aria-hidden="true">📞</span> {t('hospital.call')}
          </a>
        )}
        {!real && (
          <Link to={`/hospitals/${data.id}/opd`} className="btn btn-secondary">
            <span aria-hidden="true">🕘</span> {t('hospital.allOpd')}
          </Link>
        )}
      </div>

      {real && <RealBookingHelp variant="real" realBooking={data.realBooking} />}

      {mapDepartments.length > 0 && (
        <section aria-labelledby="hospital-map-departments" className="space-y-3">
          <div>
            <h2 id="hospital-map-departments" className="text-2xl font-bold">
              {t('hospital.mapDepartments')}
            </h2>
            <p className="text-base text-muted">{t('hospital.mapDepartmentsTip')}</p>
          </div>
          <ul className="flex flex-wrap gap-2">
            {mapDepartments.map((specialty) => (
              <li key={specialty} className="chip bg-surface text-base">
                {departmentName(specialty)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {departments.length > 0 && (
        <section aria-labelledby="hospital-departments" className="space-y-3">
          <div>
            <h2 id="hospital-departments" className="text-2xl font-bold">
              {t('hospital.departments')}
            </h2>
            <p className="text-base text-muted">{t('hospital.departmentsTip')}</p>
          </div>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {departments.map((department) => (
              <li key={department.id ?? department.specialty}>
                <Link
                  to={`/hospitals/${data.id}/opd${toQuery({ specialty: department.specialty })}`}
                  className={`card block h-full space-y-2 hover:border-brand ${
                    department.specialty === focus?.specialty ? 'border-2 border-brand' : ''
                  }`}
                >
                  <span className="flex items-center gap-2 text-xl font-bold break-words text-brand-dark">
                    <span aria-hidden="true">{department.icon}</span>
                    {department.name}
                  </span>
                  <OpdStatus opd={department.opd} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.facilities?.length > 0 && (
        <section aria-labelledby="hospital-facilities" className="space-y-3">
          <h2 id="hospital-facilities" className="text-2xl font-bold">
            {t('hospital.facilities')}
          </h2>
          <ul className="flex flex-wrap gap-2">
            {data.facilities.map((facility) => (
              <li key={facility} className="chip bg-surface text-base">
                {facilityName(facility)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.notices?.length > 0 && (
        <section aria-labelledby="hospital-notices" className="space-y-3">
          <h2 id="hospital-notices" className="text-2xl font-bold">
            {t('hospital.notices')}
          </h2>
          <ul className="space-y-2">
            {data.notices.map((notice) => (
              <li key={notice} className="rounded-xl bg-warn-soft p-3 text-lg break-words text-warn-ink">
                {notice}
              </li>
            ))}
          </ul>
        </section>
      )}

      <SourceNote hospital={data} />

      <p className="rounded-xl bg-brand-soft p-3 text-lg text-brand-dark">
        <span aria-hidden="true">🗣️ </span>
        {t(real ? 'hospital.voiceTipReal' : 'hospital.voiceTip')}
      </p>
    </div>
  );
}
