import { useLanguage } from '../hooks/useLanguage.js';

// All 23 languages as big buttons, plus a note on what works in each. English and Hindi are fully written in
// the app. Others show Hindi or English buttons; their replies come in the language itself when the AI helper is on.
export function LanguageGrid({ onPick }) {
  const { t, languages, language, chosen, setLanguage } = useLanguage();
  const nativeName = (code) => languages.find((item) => item.code === code)?.nativeName ?? code;
  const aiReplies = languages.some((item) => !item.builtIn && item.repliesInOwnLanguage);

  const supportText = (item) => {
    const screen = nativeName(item.fallback ?? 'en');
    if (item.builtIn) return t('language.full');
    if (item.repliesInOwnLanguage) return t('language.ownReplies', { screen });
    return t('language.repliesIn', { language: screen });
  };

  return (
    <>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {languages.map((item) => {
          const selected = chosen && item.code === language;
          return (
            <li key={item.code}>
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setLanguage(item.code);
                  onPick?.(item.code);
                }}
                className={`card flex min-h-24 w-full flex-col items-start gap-1 text-left ${
                  selected ? 'border-4 border-brand' : 'hover:border-brand'
                }`}
              >
                <span lang={item.bcp47} dir={item.rtl ? 'rtl' : 'ltr'} className="text-2xl font-bold">
                  {item.nativeName}
                </span>
                <span lang="en" className="text-base text-muted">
                  {item.name}
                </span>
                <span className={`text-sm font-semibold ${item.builtIn ? 'text-ok' : 'text-warn-ink'}`}>
                  {supportText(item)}
                </span>
                {selected && <span className="text-sm font-bold text-brand-dark">✓ {t('language.selected')}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-base text-muted">{t(aiReplies ? 'language.noteAi' : 'language.note')}</p>
    </>
  );
}
