import { useEffect, useState, useCallback } from 'react';
import { formatRelativeTime } from '../utils/timestamp';
import useAppStore from '../store/useAppStore';
import { useTranslation } from './useTranslation';

/**
 * Shared clock for relative-time displays.
 *
 * A single 1-second interval tick notifies every `useRelativeTime` consumer,
 * so recent records (family messages, SOS requests, rescue updates, …) show
 * accurate second-level relative timestamps ("30 seconds ago", "31 seconds ago",
 * …) without each component starting its own timer. Components that only show
 * older timestamps still benefit from the shared timer but re-render less
 * meaningfully because `formatRelativeTime` is stable across ticks.
 */
const subscribers = new Set();
let timer = null;

function start() {
  if (timer) return;
  const tick = () => {
    for (const cb of subscribers) cb();
  };
  timer = setInterval(tick, 1000);
  // Refine: unref so the timer does not keep the Node/browser process alive
  // when it is the only scheduled work.
  if (typeof timer.unref === 'function') timer.unref();
}

function stop() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

export function useRelativeTime(value) {
  const language = useAppStore(state => state.language) || 'en';
  const tr = useTranslation();
  const [display, setDisplay] = useState(() => formatRelativeTime(value, language, tr));

  const refresh = useCallback(() => {
    setDisplay(formatRelativeTime(value, language, tr));
  }, [value, language, tr]);

  useEffect(() => {
    refresh();
    subscribers.add(refresh);
    start();
    return () => {
      subscribers.delete(refresh);
      if (subscribers.size === 0) stop();
    };
  }, [value, refresh]);

  return display;
}
