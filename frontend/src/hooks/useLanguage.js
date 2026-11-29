import { useContext } from 'react';
import { LanguageContext } from '../context/contexts.js';

// { language, info, uiLanguage, languages, chosen, setLanguage, t, departments, departmentName }
export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error('useLanguage must be used inside <LanguageProvider>.');
  return value;
}
