import { useLanguage } from '../hooks/useLanguage.js';
import { errorText } from '../translations/index.js';

export function Loading({ label }) {
  const { t } = useLanguage();
  return (
    <p role="status" className="flex items-center gap-3 py-6 text-lg text-muted">
      <span
        aria-hidden="true"
        className="h-7 w-7 animate-spin rounded-full border-4 border-brand border-t-transparent motion-reduce:animate-none"
      />
      {label ?? t('common.loading')}
    </p>
  );
}

export function ErrorBox({ error, message, onRetry }) {
  const { t } = useLanguage();
  return (
    <div role="alert" className="rounded-2xl border-2 border-danger bg-danger-soft p-4">
      <p className="text-lg font-semibold">{message ?? errorText(t, error)}</p>
      {onRetry && (
        <button type="button" className="btn btn-secondary mt-3" onClick={onRetry}>
          {t('common.retry')}
        </button>
      )}
    </div>
  );
}
