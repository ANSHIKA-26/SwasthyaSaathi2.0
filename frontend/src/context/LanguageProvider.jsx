import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../services/api.js';
import { translator } from '../translations/index.js';
import { keepTrying, local } from '../utils/storage.js';
import { LanguageContext } from './contexts.js';

const STORAGE_KEY = 'ss.language';

// Used until the full list of 23 languages arrives from the server.
const STARTER = [
  { code: 'en', name: 'English', nativeName: 'English', bcp47: 'en-IN', script: 'Latn', builtIn: true },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', bcp47: 'hi-IN', script: 'Deva', builtIn: true },
];

// Screen text is written in English and Hindi. Languages in the same script as Hindi show Hindi, others English.
const screenLanguageFor = (info) => (info.builtIn ? info.code : info.script === 'Deva' ? 'hi' : 'en');

// "general_medicine" -> "General medicine" (only used if the department list could not load).
const prettify = (id) => String(id ?? '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

export function LanguageProvider({ children }) {
  const [saved, setSaved] = useState(() => local.get(STORAGE_KEY));
  const [list, setList] = useState(null);
  const [departments, setDepartments] = useState([]);

  useEffect(() => keepTrying(api.languages, setList), []);

  const languages = list?.languages ?? STARTER;
  const known = languages.find((language) => language.code === saved);
  // Before the list arrives, trust the saved choice; afterwards only accept known codes.
  const language = known || (!list && saved) ? saved : 'en';
  const info = known ?? languages.find((l) => l.code === 'en') ?? STARTER[0];
  const uiLanguage = screenLanguageFor(info);
  const t = useMemo(() => translator(uiLanguage), [uiLanguage]);

  const setLanguage = useCallback((code) => {
    local.set(STORAGE_KEY, code);
    setSaved(code);
  }, []);

  useEffect(() => {
    document.documentElement.lang = uiLanguage;
    document.title = `${t('app.name')} – ${t('app.tagline')}`;
  }, [uiLanguage, t]);

  useEffect(() => keepTrying(() => api.departments(uiLanguage), (data) => setDepartments(data.departments)), [uiLanguage]);

  const departmentName = useCallback(
    (id) => departments.find((department) => department.id === id)?.name ?? prettify(id),
    [departments],
  );

  const value = useMemo(
    () => ({
      language,
      info,
      uiLanguage,
      languages,
      chosen: Boolean(saved),
      setLanguage,
      t,
      departments,
      departmentName,
    }),
    [language, info, uiLanguage, languages, saved, setLanguage, t, departments, departmentName],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
