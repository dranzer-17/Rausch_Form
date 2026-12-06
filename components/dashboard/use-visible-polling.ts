import { useEffect, useRef } from 'react';

/** Dashboard data refresh interval. Polls only while the tab is visible. */
export const REFRESH_MS = 60_000;

/**
 * Calls `load` once on mount, then every `REFRESH_MS` while the tab is visible.
 * When a hidden tab comes back, it reloads only if the data is older than `REFRESH_MS`.
 * `load` gets an AbortSignal that fires when the deps change or the component unmounts.
 * Pass `enabled: false` to skip polling entirely.
 */
export function useVisiblePolling(load: (signal: AbortSignal) => void, deps: readonly unknown[], enabled = true) {
  const loadRef = useRef(load);
  useEffect(() => { loadRef.current = load; });

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let lastLoad = 0;
    const run = () => { lastLoad = Date.now(); loadRef.current(controller.signal); };
    const tick = () => { if (!document.hidden) run(); };
    const onVisible = () => { if (!document.hidden && Date.now() - lastLoad >= REFRESH_MS) run(); };
    run();
    const interval = window.setInterval(tick, REFRESH_MS);
    document.addEventListener('visibilitychange', onVisible);
    return () => { controller.abort(); window.clearInterval(interval); document.removeEventListener('visibilitychange', onVisible); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- callers pass the values that should restart polling
  }, [enabled, ...deps]);
}
