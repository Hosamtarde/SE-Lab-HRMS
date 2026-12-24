import { useEffect, useRef, useState } from 'react';

function prefersMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function useCountUp(target: number, duration = 900): number {
  const [animate] = useState(prefersMotion);
  const [value, setValue] = useState(animate ? 0 : target);
  const frame = useRef(0);

  useEffect(() => {
    if (!animate) {
      return;
    }
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.max(0, Math.min(1, (now - start) / duration));
      setValue(target * (1 - Math.pow(1 - progress, 3)));
      if (progress < 1) {
        frame.current = window.requestAnimationFrame(tick);
      }
    };
    frame.current = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame.current);
  }, [animate, target, duration]);

  return animate ? value : target;
}
