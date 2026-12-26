import { useSyncExternalStore } from 'react';

/**
 * Rounds a CSS length to whole screen pixels. A page canvas must cover exactly as many
 * screen pixels as it has: otherwise the browser resamples it and the text looks blurry.
 * Browsers cut lengths down to 1/64 px, which could lose a pixel: go up to the next 1/64.
 */
export const snapToPixels = (cssLength: number, dpr: number) =>
  Math.ceil((Math.round(cssLength * dpr) / dpr) * 64 - 1e-6) / 64;

const pixelRatio = () => window.devicePixelRatio || 1;

function onPixelRatioChange(notify: () => void) {
  let query: MediaQueryList;
  const watch = () => {
    // The query only matches the current ratio, so it is made again after each change.
    query = window.matchMedia(`(resolution: ${pixelRatio()}dppx)`);
    query.addEventListener('change', changed, { once: true });
  };
  const changed = () => {
    watch();
    notify();
  };
  watch();
  return () => query.removeEventListener('change', changed);
}

/** Screen pixels per CSS pixel; changes with the browser zoom or the monitor. */
export const usePixelRatio = () => useSyncExternalStore(onPixelRatioChange, pixelRatio);
