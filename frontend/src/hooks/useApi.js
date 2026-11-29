import { useCallback, useEffect, useEffectEvent, useState } from 'react';

// Loads data for a page. Runs again when `deps` change; `reload()` tries again after an error.
// A reply is kept with the request it answers, so a page never shows data from an older request.
export function useApi(load, deps) {
  const key = JSON.stringify(deps);
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState({ key: null, nonce: -1, data: null, error: null });
  const run = useEffectEvent((signal) => load(signal));

  useEffect(() => {
    const controller = new AbortController();
    run(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ key, nonce, data, error: null });
      },
      (error) => {
        if (!controller.signal.aborted) setResult({ key, nonce, data: null, error });
      },
    );
    return () => controller.abort();
  }, [key, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  // While reloading the same request, the old data stays on screen.
  const sameRequest = result.key === key;
  const loading = !sameRequest || result.nonce !== nonce;
  return { data: sameRequest ? result.data : null, error: loading ? null : result.error, loading, reload };
}
