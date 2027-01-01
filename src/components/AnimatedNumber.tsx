import { useEffect, useRef, useState } from 'react';

interface AnimatedNumberProps {
  value: number;
  /** Formats the current in-flight value for display. Defaults to a rounded integer. */
  format?: (value: number) => string;
  /** Count-up duration in milliseconds. Ease-out, 450ms by default. */
  duration?: number;
  className?: string;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * Rolls a number from its previous value to the next one with an ease-out curve.
 * Progress bars share the same 450ms ease-out timing through CSS.
 */
export function AnimatedNumber({ value, format, duration = 450, className }: AnimatedNumberProps) {
  const [display, setDisplay] = useState(value);
  const displayRef = useRef(value);
  const frameRef = useRef<number | null>(null);

  useEffect(() => {
    const from = displayRef.current;
    if (from === value) {
      setDisplay(value);
      return;
    }
    const finish = () => {
      displayRef.current = value;
      setDisplay(value);
    };
    if (prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
      finish();
      return;
    }
    const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const step = (now: number) => {
      const elapsed = Math.max(0, now - startedAt);
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = from + (value - from) * eased;
      displayRef.current = next;
      setDisplay(next);
      if (t < 1) {
        frameRef.current = requestAnimationFrame(step);
      } else {
        frameRef.current = null;
        finish();
      }
    };
    frameRef.current = requestAnimationFrame(step);
    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
  }, [value, duration]);

  const text = format ? format(display) : String(Math.round(display));
  return <span className={className}>{text}</span>;
}
