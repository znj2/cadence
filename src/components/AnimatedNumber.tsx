import { useEffect, useRef, useState } from 'react';
import { SHOWCASE_EASE_POINTS } from '../lib/showcase';

export type EasingFn = (t: number) => number;

/** Ease-out cubic. The default for the regular app pages. */
export function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Converts a CSS cubic-bezier(x1, y1, x2, y2) curve into a JS easing function,
 * so number roll-ups use the exact same curve as CSS transitions.
 */
export function cubicBezierEasing(x1: number, y1: number, x2: number, y2: number): EasingFn {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
  const sampleDX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  const solveX = (x: number) => {
    let t = x;
    for (let index = 0; index < 8; index += 1) {
      const error = sampleX(t) - x;
      if (Math.abs(error) < 1e-5) return t;
      const slope = sampleDX(t);
      if (Math.abs(slope) < 1e-6) break;
      t -= error / slope;
    }
    let low = 0;
    let high = 1;
    t = x;
    for (let index = 0; index < 20; index += 1) {
      const value = sampleX(t);
      if (Math.abs(value - x) < 1e-5) return t;
      if (value < x) low = t;
      else high = t;
      t = (low + high) / 2;
    }
    return t;
  };
  return (t: number) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return sampleY(solveX(t));
  };
}

/** cubic-bezier(0.22, 1, 0.36, 1), shared by the showcase readouts and CSS bars. */
export const REEL_EASE = cubicBezierEasing(
  SHOWCASE_EASE_POINTS[0],
  SHOWCASE_EASE_POINTS[1],
  SHOWCASE_EASE_POINTS[2],
  SHOWCASE_EASE_POINTS[3]
);

interface AnimatedNumberProps {
  value: number;
  /** Formats the current in-flight value for display. Defaults to a rounded integer. */
  format?: (value: number) => string;
  /** Count-up duration in milliseconds. Ease-out, 450ms by default. */
  duration?: number;
  /** Optional timing curve. Defaults to ease-out cubic. */
  easing?: EasingFn;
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
 * Progress bars share the same timing through CSS.
 */
export function AnimatedNumber({ value, format, duration = 450, easing, className }: AnimatedNumberProps) {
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
    const ease = easing ?? easeOutCubic;
    const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const step = (now: number) => {
      const elapsed = Math.max(0, now - startedAt);
      const t = Math.min(1, elapsed / duration);
      const eased = ease(t);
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
  }, [value, duration, easing]);

  const text = format ? format(display) : String(Math.round(display));
  return <span className={className}>{text}</span>;
}
