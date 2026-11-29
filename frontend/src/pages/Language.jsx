import { useNavigate } from 'react-router';
import { BackButton } from '../components/BackButton.jsx';
import { LanguageGrid } from '../components/LanguageGrid.jsx';
import { useLanguage } from '../hooks/useLanguage.js';
import { useScreen } from '../hooks/useVoice.js';
import { goBack } from '../utils/storage.js';

export default function Language() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  useScreen({ name: 'language' });

  return (
    <div className="space-y-4">
      <BackButton />
      <div>
        <h1 className="page-title">{t('language.title')}</h1>
        <p className="mt-1 text-lg">{t('language.subtitle')}</p>
      </div>
      <LanguageGrid onPick={() => goBack(navigate)} />
    </div>
  );
}
