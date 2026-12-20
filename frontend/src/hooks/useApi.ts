import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api/client';

interface ApiState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

export function useApi<T>(path: string) {
  const [state, setState] = useState<ApiState<T>>({
    data: null,
    loading: true,
    error: null,
  });
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    // Ignores a late response after the path changed or the page was closed.
    let ignore = false;
    setState({ data: null, loading: true, error: null });

    apiRequest<T>(path).then(
      (data) => {
        if (!ignore) {
          setState({ data, loading: false, error: null });
        }
      },
      (error: unknown) => {
        if (!ignore) {
          const message = error instanceof Error ? error.message : String(error);
          setState({ data: null, loading: false, error: message });
        }
      },
    );

    return () => {
      ignore = true;
    };
  }, [path, reloadCount]);

  const reload = useCallback(() => setReloadCount((count) => count + 1), []);

  return { ...state, reload };
}
