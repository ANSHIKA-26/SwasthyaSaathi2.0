import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { toQuery } from '../services/api.js';
import { getPosition } from '../utils/location.js';

// "Use my location": asks the phone where it is, then shows the hospitals near there.
export function useNearMe() {
  const navigate = useNavigate();
  const [state, setState] = useState({ locating: false, denied: false });
  const busy = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const findNearMe = useCallback(
    async (specialty) => {
      if (busy.current) return;
      busy.current = true;
      setState({ locating: true, denied: false });
      try {
        const { lat, lng } = await getPosition();
        // The person may have gone to another screen while the phone was looking.
        if (!mounted.current) return;
        setState({ locating: false, denied: false });
        navigate(`/results${toQuery({ lat, lng, specialty })}`);
      } catch {
        if (mounted.current) setState({ locating: false, denied: true });
      } finally {
        busy.current = false;
      }
    },
    [navigate],
  );

  return { ...state, findNearMe };
}
