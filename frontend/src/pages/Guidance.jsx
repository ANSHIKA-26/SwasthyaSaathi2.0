import { useSearchParams } from 'react-router';
import { BackButton } from '../components/BackButton.jsx';
import { ErrorBox, Loading } from '../components/Status.jsx';
import { useApi } from '../hooks/useApi.js';
import { useLanguage } from '../hooks/useLanguage.js';
import { useScreen, useVoice } from '../hooks/useVoice.js';
import { api } from '../services/api.js';

export default function Guidance() {
  const { t, language, departments } = useLanguage();
  const voice = useVoice();
  const [searchParams, setSearchParams] = useSearchParams();
  const specialty = searchParams.get('specialty') || '';
  const { data, error, loading, reload } = useApi(
    (signal) => api.guidance({ specialty: specialty || undefined, lang: language }, { signal }),
    [specialty, language],
  );
  useScreen({ name: 'guidance', specialty: specialty || undefined });

  const chooseDepartment = (event) => {
    const value = event.target.value;
    setSearchParams(value ? { specialty: value } : {}, { replace: true });
  };

  const readAloud = () => {
    const text = [data.spokenSummary, ...(data.specialtyTips ?? []), data.caution].filter(Boolean).join(' ');
    voice.speak(text, { language: data.language });
  };

  return (
    <div className="space-y-6">
      <BackButton />
      <h1 className="page-title">{t('guidance.title')}</h1>

      <div>
        <label htmlFor="guidance-department" className="label">
          {t('guidance.chooseDepartment')}
        </label>
        <select id="guidance-department" className="input" value={specialty} onChange={chooseDepartment}>
          <option value="">{t('guidance.allDepartments')}</option>
          {departments.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
        </select>
      </div>

      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={reload} />}

      {data && (
        <>
          <button type="button" className="btn btn-primary w-full sm:w-auto" onClick={readAloud}>
            <span aria-hidden="true">🔊</span> {t('guidance.readAloud')}
          </button>

          {data.specialty && (data.specialtyTips?.length > 0 || data.caution) && (
            <section aria-labelledby="guidance-specialty" className="card space-y-3 border-2 border-brand">
              <h2 id="guidance-specialty" className="flex items-center gap-2 text-2xl font-bold">
                {data.specialty.icon && <span aria-hidden="true">{data.specialty.icon}</span>}
                {t('guidance.for', { department: data.specialty.name })}
              </h2>
              {data.specialtyTips?.length > 0 && (
                <ul className="list-disc space-y-2 pl-6 text-lg">
                  {data.specialtyTips.map((tip) => (
                    <li key={tip}>{tip}</li>
                  ))}
                </ul>
              )}
              {data.caution && (
                <div role="note" className="rounded-xl border-2 border-danger bg-danger-soft p-3">
                  <p className="text-lg font-bold text-danger">{t('guidance.important')}</p>
                  <p className="text-lg">{data.caution}</p>
                </div>
              )}
            </section>
          )}

          {data.sections?.map((section) => (
            <section key={section.id} aria-labelledby={`guidance-${section.id}`} className="card space-y-3">
              <h2 id={`guidance-${section.id}`} className="flex items-center gap-2 text-2xl font-bold">
                {section.icon && <span aria-hidden="true">{section.icon}</span>}
                {section.title}
              </h2>
              <ul className="list-disc space-y-2 pl-6 text-lg">
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          ))}

          {data.emergencyNumbers?.length > 0 && (
            <section aria-labelledby="guidance-helplines" className="space-y-3">
              <h2 id="guidance-helplines" className="text-2xl font-bold">
                {t('guidance.helplines')}
              </h2>
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {data.emergencyNumbers.map((entry) => (
                  <li key={entry.number}>
                    <a
                      href={`tel:${entry.number}`}
                      className="card flex min-h-16 items-center gap-3 hover:border-brand"
                    >
                      <span aria-hidden="true" className="text-2xl">
                        📞
                      </span>
                      <span className="min-w-0">
                        <span className="block text-2xl font-bold text-brand-dark">{entry.number}</span>
                        <span className="block text-base break-words">{entry.label}</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {data.disclaimer && <p className="text-base text-muted">{data.disclaimer}</p>}
        </>
      )}
    </div>
  );
}
