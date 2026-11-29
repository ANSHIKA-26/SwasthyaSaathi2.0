import { useLanguage } from '../hooks/useLanguage.js';

export const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';

// Real hospitals come from OpenStreetMap, a free map made by volunteers. Say so, and give the credit its licence asks for.
export function RealDataNotice({ count = 2 }) {
  const { t } = useLanguage();
  return (
    <p className="rounded-xl border border-brand/30 bg-brand-soft p-3 text-base text-brand-dark">
      <span aria-hidden="true">🗺️ </span>
      {t('common.realNotice', { count })}{' '}
      <a href={OSM_COPYRIGHT_URL} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4">
        {t('common.osmCredit')}
      </a>
    </p>
  );
}
