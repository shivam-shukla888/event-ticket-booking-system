import { useCallback, useEffect, useState } from 'react';
import { EventItem, eventApi } from '../api/client';

export function useEvents(token: string | null) {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState('');

  const load = useCallback(
    async (filters?: URLSearchParams) => {
      if (!token) {
        setEvents([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError('');
      try {
        const result =
          filters && [...filters].length
            ? await eventApi.search(token, filters)
            : await eventApi.list(token);
        setEvents(result);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load events.');
      } finally {
        setLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    void load();
  }, [load]);

  return { events, loading, error, refresh: load };
}
