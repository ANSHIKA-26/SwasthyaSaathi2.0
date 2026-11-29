// localStorage / sessionStorage that never crash (some browsers block them in private mode).
const safe = (area) => ({
  get(key) {
    try {
      return window[area].getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      window[area].setItem(key, value);
    } catch {
      // Storage is full or blocked: the app still works, it just forgets after a reload.
    }
  },
  remove(key) {
    try {
      window[area].removeItem(key);
    } catch {
      // Same as above.
    }
  },
});

export const local = safe('localStorage');
export const session = safe('sessionStorage');

// Calls load() until it works, waiting 2 s, 4 s, 8 s … (at most 30 s) between tries.
// Returns a function that stops trying.
export function keepTrying(load, onData) {
  let stopped = false;
  let timer = null;
  let delay = 2000;
  const attempt = () => {
    load().then(
      (data) => {
        if (!stopped) onData(data);
      },
      () => {
        if (stopped) return;
        timer = setTimeout(attempt, delay);
        delay = Math.min(delay * 2, 30000);
      },
    );
  };
  attempt();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}

// Back to the previous screen, or home when this is the first screen of the visit.
export function goBack(navigate) {
  if (window.history.state?.idx > 0) navigate(-1);
  else navigate('/');
}
