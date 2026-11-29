import { useContext, useEffect } from 'react';
import { VoiceContext } from '../context/contexts.js';

export function useVoice() {
  const value = useContext(VoiceContext);
  if (!value) throw new Error('useVoice must be used inside <VoiceProvider>.');
  return value;
}

// Each page tells the voice helper what is on screen, so "the second one" or "yes" can be understood.
export function useScreen(screen) {
  const { setScreen } = useVoice();
  const key = JSON.stringify(screen);
  useEffect(() => {
    setScreen(JSON.parse(key));
  }, [key, setScreen]);
}
