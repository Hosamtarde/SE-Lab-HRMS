import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useCountUp } from './useCountUp';
import { useMediaQuery } from './useMediaQuery';

function stubMatchMedia(matches: boolean) {
  const listeners = new Set<() => void>();
  const list = {
    matches,
    addEventListener: vi.fn((_: string, listener: () => void) => listeners.add(listener)),
    removeEventListener: vi.fn((_: string, listener: () => void) => listeners.delete(listener)),
  };
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => list),
  );
  return {
    list,
    change(next: boolean) {
      list.matches = next;
      listeners.forEach((listener) => listener());
    },
  };
}

describe('useCountUp', () => {
  it('returns the target at once without matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined);
    const { result } = renderHook(() => useCountUp(42));

    expect(result.current).toBe(42);
  });

  it('returns the target at once when reduced motion is preferred', () => {
    stubMatchMedia(true);
    const { result } = renderHook(() => useCountUp(7));

    expect(result.current).toBe(7);
  });

  it('counts from zero to the target over the duration', () => {
    stubMatchMedia(false);
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((callback: FrameRequestCallback) => frames.push(callback)),
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const start = performance.now();
    const { result, unmount } = renderHook(() => useCountUp(100, 1000));
    expect(result.current).toBe(0);

    act(() => frames.shift()!(start + 500));
    expect(result.current).toBeGreaterThan(50);
    expect(result.current).toBeLessThan(100);

    act(() => frames.shift()!(start + 5000));
    expect(result.current).toBe(100);
    expect(frames).toHaveLength(0);

    unmount();
    expect(cancelAnimationFrame).toHaveBeenCalled();
  });
});

describe('useMediaQuery', () => {
  it('uses the fallback without matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(renderHook(() => useMediaQuery('(min-width: 768px)')).result.current).toBe(true);
    expect(renderHook(() => useMediaQuery('(min-width: 768px)', false)).result.current).toBe(false);
  });

  it('follows changes of the query and stops listening on unmount', () => {
    const media = stubMatchMedia(false);
    const { result, unmount } = renderHook(() => useMediaQuery('(min-width: 768px)'));
    expect(result.current).toBe(false);

    act(() => media.change(true));
    expect(result.current).toBe(true);

    unmount();
    expect(media.list.removeEventListener).toHaveBeenCalled();
  });
});
