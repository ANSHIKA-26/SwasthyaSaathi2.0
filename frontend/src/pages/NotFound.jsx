import { Link } from 'react-router';
import { useLanguage } from '../hooks/useLanguage.js';
import { useScreen } from '../hooks/useVoice.js';

export default function NotFound() {
  const { t } = useLanguage();
  // Not a screen the voice helper knows; an empty screen clears what the last page said.
  useScreen({});

  return (
    <div className="space-y-4">
      <h1 className="page-title">{t('notFound.title')}</h1>
      <p className="text-lg">{t('notFound.text')}</p>
      <Link to="/" className="btn btn-primary">
        {t('common.goHome')}
      </Link>
    </div>
  );
}
