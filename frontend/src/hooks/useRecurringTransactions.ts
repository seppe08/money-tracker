import { useCallback, useEffect, useRef, useState } from 'react';

import {
  type AuthedRequester,
  errorMessage,
  fetchRecurringTransactions,
  processRecurringRequest,
  type RecurringProcessResult,
  type RecurringTransaction,
} from '@/api/client';
import { useAuth } from '@/auth/AuthContext';

export function useRecurringTransactions(isActive?: boolean) {
  const { authedRequest } = useAuth();
  const [items, setItems] = useState<RecurringTransaction[]>([]);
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
      const result = await fetchRecurringTransactions(isActive, signalRequester);
      if (requestSeq !== requestSeqRef.current || controller.signal.aborted) {
        return;
      }
      setItems(result);
      setError(null);
      setLoading(false);
    } catch (cause) {
      if (requestSeq !== requestSeqRef.current || controller.signal.aborted) {
        return;
      }
      setError(errorMessage(cause));
      setLoading(false);
    }
  }, [authedRequest, isActive]);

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

  const processDue = useCallback(async (): Promise<RecurringProcessResult> => {
    const res = await processRecurringRequest(undefined, authedRequest);
    await reload();
    return res;
  }, [authedRequest, reload]);

  return { items, loading, error, reload, processDue };
}
