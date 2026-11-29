import { Link } from 'react-router';
import { BackButton } from '../components/BackButton.jsx';
import { useApi } from '../hooks/useApi.js';
import { useLanguage } from '../hooks/useLanguage.js';
import { useNearMe } from '../hooks/useNearMe.js';
import { useScreen } from '../hooks/useVoice.js';
import { api } from '../services/api.js';

export default function Emergency() {
  const { t, language } = useLanguage();
  const nearMe = useNearMe();
  // The full list of helplines comes from the server; 108 and 112 are shown even when it cannot be reached.
  const { data } = useApi((signal) => api.guidance({ lang: language }, { signal }), [language]);
  useScreen({ name: 'emergency' });

  const numbers = data?.emergencyNumbers?.length
    ? data.emergencyNumbers
    : [
        { number: '108', label: t('emergency.ambulance') },
        { number: '112', label: t('emergency.allEmergencies') },
      ];

  return (
    <div className="space-y-6">
      <BackButton />
      <div className="space-y-2">
        <h1 className="page-title text-danger">
          <span aria-hidden="true">🚑 </span>
          {t('emergency.title')}
        </h1>
        <p className="text-xl font-semibold">{t('emergency.intro')}</p>
      </div>

      <ul className="space-y-3">
        {numbers.map((entry) => {
          const ambulance = entry.number === '108';
          return (
            <li key={entry.number}>
              <a
                href={`tel:${entry.number}`}
                className={`btn w-full flex-col gap-1 py-4 ${ambulance ? 'btn-danger min-h-24 text-2xl' : 'btn-secondary'}`}
              >
                <span className="font-bold">
                  <span aria-hidden="true">📞 </span>
                  {t('emergency.call', { number: entry.number })}
                </span>
                <span className={`text-base font-normal break-words ${ambulance ? '' : 'text-ink'}`}>{entry.label}</span>
              </a>
            </li>
          );
        })}
      </ul>

      <section aria-labelledby="emergency-hospitals" className="card space-y-3">
        <h2 id="emergency-hospitals" className="text-2xl font-bold">
          {t('emergency.findHospital')}
        </h2>
        <button
          type="button"
          className="btn btn-primary w-full sm:w-auto"
          onClick={() => nearMe.findNearMe()}
          disabled={nearMe.locating}
        >
          <span aria-hidden="true">📍</span> {nearMe.locating ? t('home.locating') : t('home.useLocation')}
        </button>
        {nearMe.locating && (
          <p role="status" className="text-base text-muted">
            {t('home.locating')}
          </p>
        )}
        {nearMe.denied && (
          <div role="alert" className="space-y-3 rounded-xl bg-danger-soft p-3">
            <p className="text-base font-semibold text-danger">{t('home.locationDenied')}</p>
            <Link to="/" className="btn btn-secondary">
              {t('common.goHome')}
            </Link>
          </div>
        )}
      </section>

      <p className="text-base text-muted">{t('emergency.note')}</p>
    </div>
  );
}
