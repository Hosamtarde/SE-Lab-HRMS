import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest } from './client';

const fetchMock = vi.fn<typeof fetch>();

function respondWith(status: number, body: unknown) {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

describe('apiRequest', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('adds the Authorization header when a token is stored', async () => {
    localStorage.setItem('token', 'abc123');
    respondWith(200, { ok: true });

    await expect(apiRequest('/health')).resolves.toEqual({ ok: true });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/health');
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer abc123');
  });

  it('does not add the Authorization header without a token', async () => {
    respondWith(200, {});

    await apiRequest('/health');

    const [, init] = fetchMock.mock.calls[0];
    expect(new Headers(init?.headers).has('Authorization')).toBe(false);
  });

  it('sends the body as JSON', async () => {
    respondWith(201, {});

    await apiRequest('/example', { method: 'POST', body: { a: 1 } });

    const [, init] = fetchMock.mock.calls[0];
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe('{"a":1}');
    expect(new Headers(init?.headers).get('Content-Type')).toBe('application/json');
  });

  it('throws ApiError with the server message on 400 and keeps the token', async () => {
    localStorage.setItem('token', 'abc123');
    respondWith(400, { message: ['email is invalid', 'password is required'] });

    const error = await apiRequest('/example').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      message: 'email is invalid, password is required',
    });
    expect(localStorage.getItem('token')).toBe('abc123');
  });

  it('throws ApiError with the server message on 401 and clears the token', async () => {
    localStorage.setItem('token', 'expired');
    respondWith(401, { message: 'Unauthorized' });

    const error = await apiRequest('/example').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 401, message: 'Unauthorized' });
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('throws ApiError when the error body is not JSON', async () => {
    fetchMock.mockResolvedValue(new Response('', { status: 500 }));

    await expect(apiRequest('/example')).rejects.toMatchObject({
      status: 500,
      message: 'Request failed with status 500',
    });
  });
});
