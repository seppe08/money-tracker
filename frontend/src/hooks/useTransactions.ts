import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  type AuthedRequester,
  errorMessage,
  fetchTransactions,
  type Transaction,
  type TransactionQuery,
} from '@/api/client';
import { useAuth } from '@/auth/AuthContext';

export function useTransactions(query?: TransactionQuery) {
  const { authedRequest } = useAuth();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const limit = query?.limit;
  const offset = query?.offset;
  const search = query?.search;
  const category = query?.category;
  const kind = query?.kind;
  const from_date = query?.from_date;
  const to_date = query?.to_date;
  const sort = query?.sort;

  const memoizedQuery = useMemo<TransactionQuery>(
    () => ({
      limit: limit ?? 100,
      offset,
      search,
      category,
      kind,
      from_date,
      to_date,
      sort,
    }),
    [limit, offset, search, category, kind, from_date, to_date, sort],
  );

  const loadData = useCallback(async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const requestSeq = ++requestSeqRef.current;

    const signalRequester: AuthedRequester = (path, options) =>
      authedRequest(path, { ...options, signal: controller.signal });

    try {
      const data = await fetchTransactions(memoizedQuery, signalRequester);
      if (requestSeq !== requestSeqRef.current || controller.signal.aborted) {
        return;
      }
      setTransactions(data.items);
      setTotal(data.total);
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

  return { transactions, total, loading, error, reload };
}
