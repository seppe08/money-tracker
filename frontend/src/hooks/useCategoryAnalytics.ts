import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  type AuthedRequester,
  type CategoryAnalyticsResponse,
  errorMessage,
  fetchCategoryAnalytics,
} from '@/api/client';
import { useAuth } from '@/auth/AuthContext';

export function useCategoryAnalytics(query?: { from_date?: string; to_date?: string }) {
  const { authedRequest } = useAuth();
  const [data, setData] = useState<CategoryAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const from_date = query?.from_date;
  const to_date = query?.to_date;

  const memoizedQuery = useMemo(
    () => ({ from_date, to_date }),
    [from_date, to_date],
  );

  const loadData = useCallback(async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const requestSeq = ++requestSeqRef.current;

    const signalRequester: AuthedRequester = (path, options) =>
      authedRequest(path, { ...options, signal: controller.signal });

    try {
      const result = await fetchCategoryAnalytics(memoizedQuery, signalRequester);
      if (requestSeq !== requestSeqRef.current || controller.signal.aborted) {
        return;
      }
      setData(result);
      setError(null);
      setLoading(false);
    } catch (cause) {
      if (requestSeq !== requestSeqRef.current || controller.signal.aborted) {
        return;
      }
      setError(errorMessage(cause));
      setLoading(false);
    }
  }, [authedRequest, memoizedQuery]);

  useEffect(() => {
    setLoading(true);
    void loadData();

    return () => {
      abortControllerRef.current?.abort();
    };
  }, [loadData]);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    await loadData();
  }, [loadData]);

  return { data, loading, error, reload };
}
