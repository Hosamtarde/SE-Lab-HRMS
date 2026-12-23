import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useApi } from './useApi';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

describe('useApi', () => {
  it('starts loading, then returns the data', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ status: 'ok' })));

    const { result } = renderHook(() => useApi<{ status: string }>('/health'));

    expect(result.current).toMatchObject({ loading: true, data: null, error: null });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toMatchObject({ data: { status: 'ok' }, error: null });
  });

  it('returns the server message as the error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ message: 'Employee not found' }, 404)));

    const { result } = renderHook(() => useApi('/employees/99'));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toMatchObject({ data: null, error: 'Employee not found' });
  });

  it('turns a failure that is not an Error into text', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue('offline'));

    const { result } = renderHook(() => useApi('/health'));

    await waitFor(() => expect(result.current.error).toBe('offline'));
  });

  it('reads the path again on reload', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json({ message: 'Server down' }, 500))
      .mockResolvedValueOnce(json([1, 2]));
    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(() => useApi<number[]>('/list'));
    await waitFor(() => expect(result.current.error).toBe('Server down'));

    act(() => result.current.reload());

    await waitFor(() => expect(result.current.data).toEqual([1, 2]));
    expect(result.current.error).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('ignores a late answer for a path that is no longer shown', async () => {
    let answerOld: (response: Response) => void = () => undefined;
    const fetchMock = vi.fn<typeof fetch>((input) =>
      String(input).endsWith('/old')
        ? new Promise<Response>((resolve) => {
            answerOld = resolve;
          })
        : Promise.resolve(json('new')),
    );
    vi.stubGlobal('fetch', fetchMock);

    const { result, rerender } = renderHook(({ path }) => useApi<string>(path), {
      initialProps: { path: '/old' },
    });
    rerender({ path: '/new' });
    await waitFor(() => expect(result.current.data).toBe('new'));

    await act(async () => {
      answerOld(json('old'));
    });

    expect(result.current.data).toBe('new');
  });
});
