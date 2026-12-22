import { useEffect, useRef, useState } from 'react';

const reducedMotion = (): boolean =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Counts from 0 to 1 once each time `runKey` changes, then calls `onEnd`.
 * With reduced motion it lands on 1 at the next frame. `null` means nothing
 * is running, and reads as 1.
 */
export const useProgress = (
  runKey: number | null,
  durationMs: number,
  onEnd: () => void
): number => {
  const [frame, setFrame] = useState<{ runKey: number; t: number } | null>(
    null
  );
  const end = useRef(onEnd);

  useEffect(() => {
    end.current = onEnd;
  });

  useEffect(() => {
    if (runKey === null) return;
    const length = reducedMotion() ? 0 : durationMs;
    const startedAt = performance.now();
    let raf = requestAnimationFrame(function tick(now) {
      const t = length <= 0 ? 1 : Math.min(1, (now - startedAt) / length);
      setFrame({ runKey, t });
      if (t < 1) raf = requestAnimationFrame(tick);
      else end.current();
    });
    return () => cancelAnimationFrame(raf);
  }, [runKey, durationMs]);

  if (runKey === null) return 1;
  return frame?.runKey === runKey ? frame.t : 0;
};

/** The current time, refreshed every `everyMs`. */
export const useNow = (everyMs: number): number => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
};

/** A moment for the server's clock to pass the mark before it is asked. */
const GRACE_MS = 1500;

/** Calls `onDue` once, just after the time `at` (epoch milliseconds) has passed. */
export const useAfter = (at: number | null, onDue: () => void): void => {
  const due = useRef(onDue);

  useEffect(() => {
    due.current = onDue;
  });

  useEffect(() => {
    if (at === null) return;
    const timer = setTimeout(
      () => due.current(),
      Math.max(0, at - Date.now()) + GRACE_MS
    );
    return () => clearTimeout(timer);
  }, [at]);
};
