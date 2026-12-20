const API_BASE = '/api';

export const TOKEN_KEY = 'token';

// Fired on window after a 401 so the auth state in React can be reset.
export const UNAUTHORIZED_EVENT = 'auth:unauthorized';

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string | string[]) {
    super(Array.isArray(message) ? message.join(', ') : message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
}

// path is relative to the API base path, e.g. "/health" calls /api/health.
export async function apiRequest<T>(
  path: string,
  { method = 'GET', body }: ApiRequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();

  if (!response.ok) {
    if (response.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    }
    throw new ApiError(
      response.status,
      readServerMessage(text) ?? `Request failed with status ${response.status}`,
    );
  }

  return (text ? JSON.parse(text) : undefined) as T;
}

// Returns undefined when the error body is empty or is not JSON (e.g. the
// proxy answers while the backend is down).
function readServerMessage(text: string): string | string[] | undefined {
  try {
    return JSON.parse(text)?.message;
  } catch {
    return undefined;
  }
}
