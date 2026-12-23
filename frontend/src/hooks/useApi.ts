import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api/client';

interface ApiAnswer<T> {
  // The request the answer belongs to (see key below).
  key: string;
  data: T | null;
  error: string | null;
}

export function useApi<T>(path: string) {
  const [answer, setAnswer] = useState<ApiAnswer<T> | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  // Changes with the path and with every reload. Until the answer for the
  // current key arrives the hook is loading and shows no older data.
  const key = `${reloadCount}:${path}`;

  useEffect(() => {
    // Ignores a late response after the path changed or the page was closed.
    let ignore = false;

    apiRequest<T>(path).then(
      (data) => {
        if (!ignore) {
          setAnswer({ key, data, error: null });
        }
      },
      (error: unknown) => {
        if (!ignore) {
          const message = error instanceof Error ? error.message : String(error);
          setAnswer({ key, data: null, error: message });
        }
      },
    );

    return () => {
      ignore = true;
    };
  }, [key, path]);

  const reload = useCallback(() => setReloadCount((count) => count + 1), []);

  const current = answer?.key === key ? answer : null;
  return {
    data: current ? current.data : null,
    loading: current === null,
    error: current ? current.error : null,
    reload,
  };
}
