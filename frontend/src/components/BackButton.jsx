import { useNavigate } from 'react-router';
import { useLanguage } from '../hooks/useLanguage.js';
import { goBack } from '../utils/storage.js';

export function BackButton() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  return (
    <button type="button" className="btn btn-secondary min-h-12 py-2" onClick={() => goBack(navigate)}>
      <span aria-hidden="true">←</span> {t('common.back')}
    </button>
  );
}
