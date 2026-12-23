import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NOTIFICATIONS_READ_EVENT } from '../api/notifications';
import { useUnreadNotifications } from './useUnreadNotifications';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

describe('useUnreadNotifications', () => {
  it('does not call the API while disabled', () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(() => useUnreadNotifications(false));

    expect(result.current).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reads the count again after a notification was marked as read', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json({ count: 2 }))
      .mockResolvedValueOnce(json({ count: 1 }));
    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(() => useUnreadNotifications(true));
    await waitFor(() => expect(result.current).toBe(2));

    act(() => {
      window.dispatchEvent(new Event(NOTIFICATIONS_READ_EVENT));
    });

    await waitFor(() => expect(result.current).toBe(1));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('keeps the last count when a later read fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(json({ count: 4 }))
        .mockResolvedValueOnce(json({ message: 'Server down' }, 500)),
    );

    const { result } = renderHook(() => useUnreadNotifications(true));
    await waitFor(() => expect(result.current).toBe(4));

    await act(async () => {
      window.dispatchEvent(new Event(NOTIFICATIONS_READ_EVENT));
    });

    expect(result.current).toBe(4);
  });

  it('shows 0 for an answer without a numeric count', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => json({ count: 'three' }));
    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(() => useUnreadNotifications(true));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(result.current).toBe(0);
  });

  it('goes back to 0 when it is disabled after a sign-out', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ count: 5 })));

    const { result, rerender } = renderHook(({ enabled }) => useUnreadNotifications(enabled), {
      initialProps: { enabled: true },
    });
    await waitFor(() => expect(result.current).toBe(5));

    rerender({ enabled: false });

    expect(result.current).toBe(0);
  });
});
