'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '@zippyra/auth';
import { hqSession } from './session';

/** Loads one answer from a service. Pass null as the path to load nothing yet. */
export function useChainData<T>(path: string | null, pick: (json: any) => T, initial: T) {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const pickLatest = useRef(pick);

  useEffect(() => {
    pickLatest.current = pick;
  });

  useEffect(() => {
    if (!path) return;
    let active = true;
    setLoading(true);
    (async () => {
      try {
        const res = await hqSession.fetch(path);
        if (!res.ok) throw new Error(await errorMessage(res, `HTTP ${res.status}`));
        const json = await res.json();
        if (active) {
          setData(pickLatest.current(json));
          setError('');
        }
      } catch (err: any) {
        if (active) setError(err?.message || 'The service is unavailable');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [path, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  return { data, loading, error, reload };
}
