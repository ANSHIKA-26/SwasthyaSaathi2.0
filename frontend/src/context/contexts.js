import { createContext } from 'react';

// Kept apart from the provider components so React's fast refresh works well.
export const LanguageContext = createContext(null);
export const AppContext = createContext(null);
export const VoiceContext = createContext(null);
