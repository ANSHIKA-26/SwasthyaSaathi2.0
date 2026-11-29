import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { LanguageGrid } from '../components/LanguageGrid.jsx';
import { useApi } from '../hooks/useApi.js';
import { useLanguage } from '../hooks/useLanguage.js';
import { useNearMe } from '../hooks/useNearMe.js';
import { useScreen, useVoice } from '../hooks/useVoice.js';
import { api, toQuery } from '../services/api.js';
import { SAMPLE_PHRASES } from '../translations/index.js';

const PINCODE = /^[1-9]\d{5}$/;

const HELP_TILES = [
  { to: '/appointments', icon: '📅', title: 'nav.appointments', note: 'home.appointmentsNote', danger: false },
  { to: '/doctor-visits', icon: '🎙️', title: 'visits.title', note: 'visits.homeNote', danger: false },
  { to: '/guidance', icon: '📋', title: 'nav.guidance', note: 'home.guidanceNote', danger: false },
  { to: '/emergency', icon: '🚑', title: 'nav.emergency', note: 'home.emergencyNote', danger: true },
];

export default function Home() {
  const { t, chosen, language, uiLanguage, departments } = useLanguage();
  const voice = useVoice();
  const navigate = useNavigate();
  const nearMe = useNearMe();
  const [place, setPlace] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [needPlace, setNeedPlace] = useState(false);
  const placeInput = useRef(null);
  const cities = useApi(() => api.cities(language), [language]);
  useScreen({ name: 'home' });

  // The very first visit: choose a language before anything else.
  if (!chosen) {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="page-title">{t('language.title')}</h1>
          <p className="mt-1 text-lg">{t('language.subtitle')}</p>
        </div>
        <LanguageGrid />
      </div>
    );
  }

  const onSearch = (event) => {
    event.preventDefault();
    const text = place.trim();
    if (!text) {
      setNeedPlace(true);
      placeInput.current?.focus();
      return;
    }
    const compact = text.replace(/\s+/g, '');
    const where = PINCODE.test(compact) ? { pincode: compact } : { q: text.slice(0, 120) };
    navigate(`/results${toQuery({ ...where, specialty })}`);
  };

  const phrases = SAMPLE_PHRASES[uiLanguage] ?? SAMPLE_PHRASES.en;
  const placeHelp = needPlace ? 'home-place-hint home-place-error' : 'home-place-hint';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">{t('home.welcome')}</h1>
        <p className="mt-2 text-lg">{t('home.intro')}</p>
      </div>

      <section aria-labelledby="home-samples" className="card space-y-3">
        <div>
          <h2 id="home-samples" className="text-2xl font-bold">
            {t('home.samplesTitle')}
          </h2>
          <p className="text-base text-muted">{t('home.samplesNote')}</p>
        </div>
        <ul className="flex flex-wrap gap-2">
          {phrases.map((phrase) => (
            <li key={phrase} className="max-w-full">
              <button
                type="button"
                className="chip min-h-12 max-w-full border-brand bg-brand-soft px-4 text-left text-lg font-medium break-words text-brand-dark"
                onClick={() => voice.sendText(phrase)}
              >
                <span aria-hidden="true">🗣️</span> “{phrase}”
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="home-search" className="card space-y-4">
        <h2 id="home-search" className="text-2xl font-bold">
          {t('home.searchTitle')}
        </h2>
        <form className="space-y-4" onSubmit={onSearch} noValidate>
          <div>
            <label htmlFor="home-place" className="label">
              {t('home.placeLabel')}
            </label>
            <input
              id="home-place"
              ref={placeInput}
              className="input"
              value={place}
              onChange={(event) => {
                setPlace(event.target.value);
                if (needPlace) setNeedPlace(false);
              }}
              maxLength={120}
              autoComplete="off"
              enterKeyHint="search"
              aria-invalid={needPlace}
              aria-describedby={placeHelp}
              dir="auto"
            />
            <p id="home-place-hint" className="mt-1 text-base text-muted">
              {t('home.placeHint')}
            </p>
            {needPlace && (
              <p id="home-place-error" role="alert" className="mt-1 text-base font-semibold text-danger">
                {t('home.needPlace')}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="home-department" className="label">
              {t('home.departmentLabel')}
            </label>
            <select
              id="home-department"
              className="input"
              value={specialty}
              onChange={(event) => setSpecialty(event.target.value)}
            >
              <option value="">{t('home.anyDepartment')}</option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-3">
            <button type="submit" className="btn btn-primary flex-1 sm:flex-none">
              <span aria-hidden="true">🔍</span> {t('home.search')}
            </button>
            <button
              type="button"
              className="btn btn-secondary flex-1 sm:flex-none"
              onClick={() => nearMe.findNearMe(specialty || undefined)}
              disabled={nearMe.locating}
            >
              <span aria-hidden="true">📍</span> {nearMe.locating ? t('home.locating') : t('home.useLocation')}
            </button>
          </div>
          {nearMe.locating && (
            <p role="status" className="text-base text-muted">
              {t('home.locating')}
            </p>
          )}
          {nearMe.denied && (
            <p role="alert" className="rounded-xl bg-danger-soft p-3 text-base font-semibold text-danger">
              {t('home.locationDenied')}
            </p>
          )}
        </form>
      </section>

      {cities.data?.cities?.length > 0 && (
        <section aria-labelledby="home-cities" className="space-y-3">
          <h2 id="home-cities" className="text-2xl font-bold">
            {t('home.citiesTitle')}
          </h2>
          <ul className="flex flex-wrap gap-2">
            {cities.data.cities.map((city) => (
              <li key={city.key}>
                <Link
                  to={`/results${toQuery({ city: city.key, specialty })}`}
                  className="chip min-h-12 bg-surface px-4 text-lg font-semibold text-brand-dark hover:border-brand"
                >
                  {city.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="home-help" className="space-y-3">
        <h2 id="home-help" className="text-2xl font-bold">
          {t('home.moreHelp')}
        </h2>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {HELP_TILES.map((tile) => (
            <li key={tile.to}>
              <Link
                to={tile.to}
                className={`card flex h-full min-h-24 items-start gap-3 ${
                  tile.danger ? 'border-2 border-danger bg-danger-soft' : 'hover:border-brand'
                }`}
              >
                <span aria-hidden="true" className="text-3xl">
                  {tile.icon}
                </span>
                <span className="min-w-0">
                  <span className={`block text-xl font-bold ${tile.danger ? 'text-danger' : 'text-brand-dark'}`}>
                    {t(tile.title)}
                  </span>
                  <span className="block text-base text-muted">{t(tile.note)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
