import { useCallback, useEffect, useRef, useState } from 'react';

import {
  type AuthedRequester,
  type BudgetListResponse,
  errorMessage,
  fetchBudgets,
} from '@/api/client';
import { useAuth } from '@/auth/AuthContext';

export function useBudgets(month?: string) {
  const { authedRequest } = useAuth();
  const [data, setData] = useState<BudgetListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const loadData = useCallback(async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const requestSeq = ++requestSeqRef.current;

    const signalRequester: AuthedRequester = (path, options) =>
      authedRequest(path, { ...options, signal: controller.signal });

    try {
      const result = await fetchBudgets(month, signalRequester);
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
  }, [authedRequest, month]);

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
