import { useLanguage } from '../hooks/useLanguage.js';

// Every hospital in this demo is made up, so say it clearly.
export function SampleNotice() {
  const { t } = useLanguage();
  return (
    <p className="rounded-xl border border-warn-ink/30 bg-warn-soft p-3 text-base text-warn-ink">
      <span aria-hidden="true">⚠️ </span>
      {t('common.sampleNotice')}
    </p>
  );
}
