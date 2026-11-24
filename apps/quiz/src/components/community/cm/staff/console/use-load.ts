'use client';

// One load hook for the console tabs: runs a typed adminApi call on mount, keeps the data, and reloads on demand. A seeded `initial`
// (tests, or a parent that already has the data) skips the first fetch. Errors read through errorText; a 404 means "not for you".

import { useCallback, useEffect, useRef, useState } from 'react';

import { errorText } from '@/lib/community/mod-errors';

import type { ApiResult } from '@/lib/community/mod-client';

export function failText(r: { status: number; error: { error: string } }): string {
  return r.status === 404 ? 'This screen is not available to you.' : r.status === 0 ? 'You are offline.' : errorText(r.error);
}

export interface Loader<T> { data: T | null; error: string | null; loading: boolean; reload: () => void; set: (v: T | null) => void }

export function useLoad<T>(fn: () => Promise<ApiResult<T>>, initial?: T | null): Loader<T> {
  const [data, setData] = useState<T | null>(initial ?? null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(initial === undefined || initial === null);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const alive = useRef(true);
  const seeded = useRef(initial !== undefined && initial !== null);
  const reload = useCallback(() => {
    setLoading(true);
    void fnRef.current().then((r) => {
      if (!alive.current) return;
      if (r.ok) {
        setData(r.data);
        setError(null);
      } else setError(failText(r));
      setLoading(false);
    });
  }, []);
  useEffect(() => {
    alive.current = true;
    if (!seeded.current) reload();
    return () => {
      alive.current = false;
    };
  }, [reload]);
  return { data, error, loading, reload, set: setData };
}
