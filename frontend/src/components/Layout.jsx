import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { useApp } from '../hooks/useApp.js';
import { useLanguage } from '../hooks/useLanguage.js';
import { VoiceAssistant } from './VoiceAssistant.jsx';

const TEXT_SIZES = [1, 1.25, 1.5, 1.75];

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function Logo() {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 64" className="h-11 w-11 shrink-0">
      <rect width="64" height="64" rx="14" fill="#0f766e" />
      <path
        fill="#fff"
        d="M32 52s-17-10.2-17-23.2C15 21.7 20.2 17 26 17c2.9 0 4.8 1.2 6 2.8 1.2-1.6 3.1-2.8 6-2.8 5.8 0 11 4.7 11 11.8C49 41.8 32 52 32 52Z"
      />
      <path fill="#0f766e" d="M29.5 26h5v5h5v5h-5v5h-5v-5h-5v-5h5z" />
    </svg>
  );
}

const navClass = ({ isActive }) =>
  `rounded-xl px-3 py-2 text-lg font-semibold whitespace-nowrap ${
    isActive ? 'bg-brand text-on-brand' : 'text-brand-dark hover:bg-brand-soft'
  }`;

export function Layout() {
  const { t, info } = useLanguage();
  const { prefs, updatePrefs } = useApp();
  const { pathname } = useLocation();

  const size = `${Math.round(prefs.fontScale * 100)}%`;
  const bigger = TEXT_SIZES.find((scale) => scale > prefs.fontScale);
  const smaller = TEXT_SIZES.filter((scale) => scale < prefs.fontScale).at(-1);

  const toggle = 'chip min-h-12 font-semibold';
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only z-[1200] rounded-xl bg-brand px-4 py-3 text-on-brand focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        {t('app.skip')}
      </a>
      <ScrollToTop />

      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 px-3 py-2">
          <Link to="/" className="mr-auto flex items-center gap-2 rounded-xl">
            <Logo />
            <span className="leading-tight">
              <span className="block text-xl font-bold text-brand-dark">{t('app.name')}</span>
              <span className="block text-sm text-muted">{t('app.tagline')}</span>
            </span>
          </Link>
          <Link to="/language" className={toggle} aria-label={`${t('nav.language')}: ${info.nativeName}`}>
            <span aria-hidden="true">🌐</span> {info.nativeName}
          </Link>
          <button
            type="button"
            className={toggle}
            onClick={() => updatePrefs({ fontScale: smaller })}
            disabled={smaller === undefined}
            aria-label={t('a11y.textSmaller', { size })}
          >
            A<span aria-hidden="true">−</span>
          </button>
          <button
            type="button"
            className={toggle}
            onClick={() => updatePrefs({ fontScale: bigger })}
            disabled={bigger === undefined}
            aria-label={t('a11y.textBigger', { size })}
          >
            A<span aria-hidden="true">+</span>
          </button>
          <button
            type="button"
            className={toggle}
            aria-pressed={prefs.highContrast}
            aria-label={t('a11y.contrast')}
            onClick={() => updatePrefs({ highContrast: !prefs.highContrast })}
          >
            <span aria-hidden="true">◐</span>
          </button>
          <button
            type="button"
            className={toggle}
            aria-pressed={prefs.autoSpeak}
            aria-label={t('a11y.autoSpeak')}
            onClick={() => updatePrefs({ autoSpeak: !prefs.autoSpeak })}
          >
            <span aria-hidden="true">{prefs.autoSpeak ? '🔊' : '🔇'}</span>
          </button>
          <a href="tel:108" className="btn btn-danger min-h-12 px-4 py-2" aria-label={t('a11y.sos')}>
            SOS 108
          </a>
        </div>
        <nav aria-label={t('nav.main')} className="mx-auto max-w-5xl overflow-x-auto px-3 pb-2">
          <ul className="flex gap-1">
            <li>
              <NavLink to="/" end className={navClass}>
                {t('nav.home')}
              </NavLink>
            </li>
            <li>
              <NavLink to="/appointments" className={navClass}>
                {t('nav.appointments')}
              </NavLink>
            </li>
            <li>
              <NavLink to="/doctor-visits" className={navClass}>
                {t('visits.title')}
              </NavLink>
            </li>
            <li>
              <NavLink to="/guidance" className={navClass}>
                {t('nav.guidance')}
              </NavLink>
            </li>
            <li>
              <NavLink to="/emergency" className={navClass}>
                {t('nav.emergency')}
              </NavLink>
            </li>
          </ul>
        </nav>
      </header>

      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-5xl flex-1 px-3 py-4 outline-none">
        <Outlet />
      </main>

      {pathname !== '/doctor-visits' && <VoiceAssistant />}
    </div>
  );
}
