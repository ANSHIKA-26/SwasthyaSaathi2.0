import { lazy, Suspense, useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router';
import { BackButton } from '../components/BackButton.jsx';
import { HospitalCard } from '../components/HospitalCard.jsx';
import { RealDataNotice } from '../components/RealDataNotice.jsx';
import { SampleNotice } from '../components/SampleNotice.jsx';
import { ErrorBox, Loading } from '../components/Status.jsx';
import { useApi } from '../hooks/useApi.js';
import { useLanguage } from '../hooks/useLanguage.js';
import { useScreen } from '../hooks/useVoice.js';
import { api, toQuery } from '../services/api.js';

// The map library is big, so it is only downloaded when there are hospitals to show.
const HospitalMap = lazy(() => import('../components/HospitalMap.jsx'));

// What a search link may hold (the voice helper uses the same names).
const SEARCH_KEYS = ['q', 'city', 'locality', 'pincode', 'lat', 'lng', 'placeName', 'specialty', 'category', 'maxDistanceKm'];
const CATEGORY_KEYS = ['medical_college', 'district', 'general', 'chc', 'uphc'];
const DISTANCES_KM = [2, 5, 10, 25];

// Why sample hospitals are shown near a place instead of real ones.
const FALLBACK_TEXT = {
  loading: 'results.realLoading',
  unavailable: 'results.realUnavailable',
  none_found: 'results.realNoneFound',
};
// Real hospitals for a new area take a few seconds to download, so the page looks again by itself a few times.
const AUTO_RETRY_MS = 6000;
const AUTO_RETRIES = 3;

function placeLabel(location) {
  if (!location?.name) return null;
  if (location.type === 'pincode' && location.pincode && location.pincode !== location.name) {
    return `${location.name} (${location.pincode})`;
  }
  return location.name;
}

// Show only one kind of hospital, or only hospitals within some distance. Changing one searches again.
function Filters({ category, maxDistanceKm, showDistance, onChange }) {
  const { t } = useLanguage();
  const km = Number(maxDistanceKm) || null;
  const kmOptions = km && !DISTANCES_KM.includes(km) ? [...DISTANCES_KM, km].sort((a, b) => a - b) : DISTANCES_KM;
  return (
    <section aria-labelledby="results-filters" className="card space-y-3">
      <h2 id="results-filters" className="text-xl font-bold">
        <span aria-hidden="true">⚙️ </span>
        {t('results.filters')}
      </h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="filter-type" className="label">
            {t('results.typeLabel')}
          </label>
          <select
            id="filter-type"
            className="input"
            value={category ?? ''}
            onChange={(event) => onChange({ category: event.target.value })}
          >
            <option value="">{t('results.anyType')}</option>
            {CATEGORY_KEYS.map((key) => (
              <option key={key} value={key}>
                {t(`category.${key}`)}
              </option>
            ))}
          </select>
        </div>
        {showDistance && (
          <div>
            <label htmlFor="filter-distance" className="label">
              {t('results.distanceLabel')}
            </label>
            <select
              id="filter-distance"
              className="input"
              value={km ?? ''}
              onChange={(event) => onChange({ maxDistanceKm: event.target.value })}
            >
              <option value="">{t('results.anyDistance')}</option>
              {kmOptions.map((value) => (
                <option key={value} value={value}>
                  {t('results.withinKm', { km: value })}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      {(category || km) && (
        <button type="button" className="btn btn-secondary" onClick={() => onChange({ category: '', maxDistanceKm: '' })}>
          {t('results.clearFilters')}
        </button>
      )}
    </section>
  );
}

export default function Results() {
  const { t, language, departmentName } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const params = {};
  for (const key of SEARCH_KEYS) {
    const value = searchParams.get(key)?.trim();
    if (value) params[key] = value;
  }
  const { data, error, loading, reload } = useApi(
    (signal) => api.searchHospitals({ ...params, lang: language }, { signal }),
    [params, language],
  );

  const hospitals = data?.hospitals ?? [];
  // The server may find the department in the words ("eye hospital in Delhi").
  const specialty = data?.query?.specialty ?? params.specialty;
  useScreen({ name: 'results', resultIds: data ? hospitals.map((hospital) => hospital.id) : undefined, specialty });

  const realCount = hospitals.filter((hospital) => hospital.source === 'openstreetmap').length;
  const fallbackText = FALLBACK_TEXT[data?.fallbackReason];
  const stillLoading = data?.fallbackReason === 'loading';
  const searchKey = JSON.stringify([params, language]);
  const autoRetry = useRef({ key: null, count: 0 });
  useEffect(() => {
    if (!stillLoading || loading) return undefined;
    const tries = autoRetry.current;
    if (tries.key !== searchKey) {
      tries.key = searchKey;
      tries.count = 0;
    }
    if (tries.count >= AUTO_RETRIES) return undefined;
    const timer = setTimeout(() => {
      tries.count += 1;
      reload();
    }, AUTO_RETRY_MS);
    return () => clearTimeout(timer);
  }, [stillLoading, loading, searchKey, reload]);

  const location = data?.location;
  const place = placeLabel(location);
  const searchedFor = params.q ?? params.locality ?? params.city ?? params.pincode ?? params.placeName ?? '';
  const specialtyName = data?.query?.specialtyName ?? (specialty ? departmentName(specialty) : null);
  const categoryKey = data?.query?.category ? `category.${data.query.category}` : null;
  const center = location?.type === 'coords' ? { lat: location.lat, lng: location.lng } : undefined;
  const filtersOn = Boolean(params.category || params.maxDistanceKm);
  // Filters replace this page in the history, so "Back" still goes to the page before the search.
  const changeFilters = (changes) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="space-y-4">
      <BackButton />
      <h1 className="page-title">{t('results.title')}</h1>

      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={reload} />}

      {data && (
        <>
          <div className="space-y-2">
            {place && <p className="text-xl font-semibold">{t('results.near', { place })}</p>}
            {!place && location?.type === 'coords' && <p className="text-xl font-semibold">{t('results.nearYou')}</p>}
            <p role="status" className="text-lg">
              {t('results.count', { count: data.count })}
            </p>
            {(specialtyName || (categoryKey && t.has(categoryKey))) && (
              <div className="flex flex-wrap gap-2">
                {specialtyName && (
                  <span className="chip bg-brand-soft text-brand-dark">
                    {t('results.department')}: {specialtyName}
                  </span>
                )}
                {categoryKey && t.has(categoryKey) && <span className="chip bg-surface">{t(categoryKey)}</span>}
              </div>
            )}
          </div>

          {(hospitals.length > 0 || filtersOn) && (
            <Filters
              category={params.category}
              maxDistanceKm={params.maxDistanceKm}
              showDistance={Boolean(location)}
              onChange={changeFilters}
            />
          )}

          {data.widened && (
            <p className="rounded-xl bg-warn-soft p-3 text-lg text-warn-ink">{t('results.widened', { km: data.radiusKm })}</p>
          )}
          {location?.approximate && <p className="text-base text-muted">{t('results.approximate')}</p>}

          {fallbackText && (
            <div className="space-y-3 rounded-xl bg-warn-soft p-3 text-warn-ink">
              <p className="text-lg">{t(fallbackText)}</p>
              {stillLoading && (
                <button type="button" className="btn btn-secondary" onClick={reload} disabled={loading}>
                  {loading ? t('common.loading') : t('common.retry')}
                </button>
              )}
            </div>
          )}

          {hospitals.length === 0 && (
            <section className="card space-y-3" aria-live="polite">
              {data.placeNotFound && searchedFor && (
                <p className="text-lg font-semibold">{t('results.placeNotFound', { place: searchedFor })}</p>
              )}
              <p className="text-lg">{t(filtersOn ? 'results.noneFiltered' : 'results.none')}</p>
              {data.sampleCities?.length > 0 && (
                <>
                  <p className="text-lg">{t('results.tryCities')}</p>
                  <ul className="flex flex-wrap gap-2">
                    {data.sampleCities.map((city) => (
                      <li key={city}>
                        <Link
                          to={`/results${toQuery({ city, specialty })}`}
                          className="chip min-h-12 bg-surface px-4 text-lg font-semibold text-brand-dark hover:border-brand"
                        >
                          {city}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}

          {realCount > 0 && <RealDataNotice count={realCount} />}
          {hospitals.some((hospital) => hospital.isSample) && <SampleNotice />}

          {hospitals.length > 0 && (
            <>
              <Suspense
                fallback={
                  <div className="flex h-72 items-center justify-center rounded-2xl border border-line bg-surface sm:h-96">
                    <Loading />
                  </div>
                }
              >
                <HospitalMap
                  hospitals={hospitals}
                  center={center}
                  label={t('results.map')}
                  youLabel={t('results.you')}
                  specialty={specialty}
                />
              </Suspense>

              <p className="rounded-xl bg-brand-soft p-3 text-lg text-brand-dark">
                <span aria-hidden="true">🗣️ </span>
                {/* Real hospitals cannot be booked here, so do not suggest it when every result is real. */}
                {t(realCount === hospitals.length ? 'results.voiceTipReal' : 'results.voiceTip')}
              </p>

              <ol className="space-y-4">
                {hospitals.map((hospital, index) => (
                  <li key={hospital.id}>
                    <HospitalCard hospital={hospital} number={index + 1} specialty={specialty} />
                  </li>
                ))}
              </ol>
            </>
          )}
        </>
      )}

      {!loading && (
        <Link to="/" className="btn btn-secondary">
          <span aria-hidden="true">🔍</span> {t('results.newSearch')}
        </Link>
      )}
    </div>
  );
}
