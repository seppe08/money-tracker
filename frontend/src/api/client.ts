import { API_URL } from '@/api/api-url';
import {
  ApiError,
  buildQueryString,
  buildRequestUrl,
  errorMessage,
  type QueryParams,
} from './errors';

export { API_URL, ApiError, buildQueryString, buildRequestUrl, errorMessage };

const DEFAULT_TIMEOUT_MS = 15_000;

export type User = {
  id: string;
  email: string;
  display_name: string;
  currency: string;
  created_at: string;
};

export type TokenPair = {
  access_token: string;
  refresh_token: string;
  token_type: string;
  /** Access token lifetime in seconds. */
  expires_in: number;
};

export type AuthResponse = TokenPair & {
  user: User;
};

export type Transaction = {
  id: string;
  user_id: string;
  description: string;
  /** Decimal serialised by the API as a string, e.g. "-12.50". */
  amount: string;
  category: string | null;
  occurred_on: string;
  created_at: string;
  updated_at: string;
};

export type TransactionList = {
  items: Transaction[];
  total: number;
  limit: number;
  offset: number;
};

export type TransactionSummary = {
  /** Decimal strings; parse with Number() only for display. */
  balance: string;
  income: string;
  expenses: string;
  count: number;
  currency: string;
};

export type TransactionInput = {
  description: string;
  amount: string;
  category?: string | null;
  occurred_on?: string;
};

export type TransactionUpdateInput = Partial<TransactionInput>;

export type SortOrder = 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';
export type TransactionKind = 'income' | 'expense';

export type TransactionQuery = {
  limit?: number;
  offset?: number;
  search?: string;
  category?: string;
  kind?: TransactionKind;
  from_date?: string;
  to_date?: string;
  sort?: SortOrder;
};

export type HealthResponse = {
  status: string;
  environment: string;
  version: string;
};

export type CategorySpendingItem = {
  category: string;
  amount: string;
  count: number;
  percentage: number;
};

export type CategoryAnalyticsResponse = {
  items: CategorySpendingItem[];
  total_expenses: string;
  currency: string;
};

export type MonthlyTrendItem = {
  month: string;
  label: string;
  income: string;
  expenses: string;
  net: string;
};

export type MonthlyAnalyticsResponse = {
  items: MonthlyTrendItem[];
  currency: string;
};

export type TransactionImportResult = {
  imported: number;
  skipped: number;
  errors: string[];
};

export type BudgetWithSpend = {
  id: string;
  category: string;
  monthly_limit: string;
  spent: string;
  remaining: string;
  percentage: number;
  is_over_budget: boolean;
  currency: string;
};

export type BudgetListResponse = {
  items: BudgetWithSpend[];
  total_budget: string;
  total_spent: string;
  currency: string;
  month: string;
};

export type BudgetCreateInput = {
  category: string;
  monthly_limit: string;
};

export type BudgetUpdateInput = {
  monthly_limit: string;
};

export type FrequencyType = 'daily' | 'weekly' | 'monthly' | 'yearly';

export type RecurringTransaction = {
  id: string;
  user_id: string;
  description: string;
  amount: string;
  category: string | null;
  frequency: FrequencyType;
  start_date: string;
  next_date: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type RecurringCreateInput = {
  description: string;
  amount: string;
  category?: string | null;
  frequency?: FrequencyType;
  start_date?: string;
};

export type RecurringUpdateInput = {
  description?: string;
  amount?: string;
  category?: string | null;
  frequency?: FrequencyType;
  is_active?: boolean;
};

export type RecurringProcessResult = {
  processed: number;
  created_transactions: string[];
};

export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  formData?: FormData;
  token?: string;
  query?: QueryParams;
  signal?: AbortSignal;
  timeoutMs?: number;
};

export type AuthedRequester = <T>(path: string, options?: RequestOptions) => Promise<T>;

export async function errorFromResponse(response: Response): Promise<ApiError> {
  let message = `Request failed with status ${response.status}.`;

  try {
    const data = (await response.json()) as { detail?: unknown };
    if (typeof data.detail === 'string') {
      message = data.detail;
    } else if (Array.isArray(data.detail)) {
      const first = data.detail[0] as { msg?: unknown } | undefined;
      if (first && typeof first.msg === 'string') {
        message = first.msg;
      }
    }
  } catch {
    // Keep the generic message when the body is not JSON.
  }

  const retryAfter = Number(response.headers.get('Retry-After'));
  return new ApiError(response.status, message, {
    requestId: response.headers.get('X-Request-ID') ?? undefined,
    retryAfterSeconds: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
  });
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };

  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.formData !== undefined) {
    // When sending FormData, do not set Content-Type header so the runtime
    // sets the appropriate multipart/form-data boundary.
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const url = buildRequestUrl(API_URL, path, options.query);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const abortFromCaller = () => controller.abort();
  options.signal?.addEventListener('abort', abortFromCaller);

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body:
        options.formData !== undefined
          ? options.formData
          : options.body === undefined
            ? undefined
            : JSON.stringify(options.body),
      signal: controller.signal,
    });
  } catch {
    if (controller.signal.aborted) {
      throw new ApiError(
        0,
        options.signal?.aborted
          ? 'The request was cancelled.'
          : 'The request timed out. Check your connection and try again.',
      );
    }
    throw new ApiError(
      0,
      `Could not reach the API at ${API_URL}. Check that the backend is running and EXPO_PUBLIC_API_URL is correct.`,
    );
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener('abort', abortFromCaller);
  }

  if (!response.ok) {
    throw await errorFromResponse(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  if (response.headers.get('content-type')?.includes('text/csv')) {
    return (await response.text()) as unknown as T;
  }

  return (await response.json()) as T;
}

export function loginRequest(email: string, password: string): Promise<AuthResponse> {
  return request<AuthResponse>('/api/v1/auth/login', {
    method: 'POST',
    body: { email, password },
  });
}

export function registerRequest(input: {
  email: string;
  password: string;
  display_name: string;
}): Promise<AuthResponse> {
  return request<AuthResponse>('/api/v1/auth/register', {
    method: 'POST',
    body: input,
  });
}

export function refreshRequest(refreshToken: string): Promise<TokenPair> {
  return request<TokenPair>('/api/v1/auth/refresh', {
    method: 'POST',
    body: { refresh_token: refreshToken },
  });
}

export function logoutRequest(refreshToken: string): Promise<void> {
  return request<void>('/api/v1/auth/logout', {
    method: 'POST',
    body: { refresh_token: refreshToken },
  });
}

export function fetchHealth(): Promise<HealthResponse> {
  return request<HealthResponse>('/api/v1/health', { method: 'GET' });
}

function sendWithAuth<T>(
  tokenOrRequester: string | AuthedRequester | undefined,
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  if (typeof tokenOrRequester === 'function') {
    return tokenOrRequester<T>(path, options);
  }
  return request<T>(path, { ...options, token: tokenOrRequester });
}

export function fetchCurrentUser(
  tokenOrRequester: string | AuthedRequester,
): Promise<User> {
  return sendWithAuth<User>(tokenOrRequester, '/api/v1/users/me');
}

export function updateProfileRequest(
  input: { display_name?: string; currency?: string },
  tokenOrRequester: string | AuthedRequester,
): Promise<User> {
  return sendWithAuth<User>(tokenOrRequester, '/api/v1/users/me', {
    method: 'PATCH',
    body: input,
  });
}

export function changePasswordRequest(
  input: { current_password: string; new_password: string },
  tokenOrRequester: string | AuthedRequester,
): Promise<void> {
  return sendWithAuth<void>(tokenOrRequester, '/api/v1/users/me/password', {
    method: 'POST',
    body: input,
  });
}

export function deleteAccountRequest(
  password: string,
  tokenOrRequester: string | AuthedRequester,
): Promise<void> {
  return sendWithAuth<void>(tokenOrRequester, '/api/v1/users/me', {
    method: 'DELETE',
    body: { password },
  });
}

export function logoutAllRequest(
  tokenOrRequester: string | AuthedRequester,
): Promise<void> {
  return sendWithAuth<void>(tokenOrRequester, '/api/v1/auth/logout-all', {
    method: 'POST',
  });
}

export function fetchTransactions(
  query: TransactionQuery,
  tokenOrRequester: string | AuthedRequester,
): Promise<TransactionList> {
  return sendWithAuth<TransactionList>(tokenOrRequester, '/api/v1/transactions', {
    query,
  });
}

export function fetchTransaction(
  id: string,
  tokenOrRequester: string | AuthedRequester,
): Promise<Transaction> {
  return sendWithAuth<Transaction>(
    tokenOrRequester,
    `/api/v1/transactions/${encodeURIComponent(id)}`,
  );
}

export function createTransactionRequest(
  input: TransactionInput,
  tokenOrRequester: string | AuthedRequester,
): Promise<Transaction> {
  return sendWithAuth<Transaction>(tokenOrRequester, '/api/v1/transactions', {
    method: 'POST',
    body: input,
  });
}

export function updateTransactionRequest(
  id: string,
  input: TransactionUpdateInput,
  tokenOrRequester: string | AuthedRequester,
): Promise<Transaction> {
  return sendWithAuth<Transaction>(
    tokenOrRequester,
    `/api/v1/transactions/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: input,
    },
  );
}

export function deleteTransactionRequest(
  id: string,
  tokenOrRequester: string | AuthedRequester,
): Promise<void> {
  return sendWithAuth<void>(
    tokenOrRequester,
    `/api/v1/transactions/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
  );
}

export function fetchTransactionSummary(
  query: TransactionQuery,
  tokenOrRequester: string | AuthedRequester,
): Promise<TransactionSummary> {
  return sendWithAuth<TransactionSummary>(tokenOrRequester, '/api/v1/transactions/summary', {
    query,
  });
}

export function fetchCategories(
  tokenOrRequester: string | AuthedRequester,
): Promise<string[]> {
  return sendWithAuth<string[]>(tokenOrRequester, '/api/v1/transactions/categories');
}

export function fetchCategoryAnalytics(
  query: { from_date?: string; to_date?: string },
  tokenOrRequester: string | AuthedRequester,
): Promise<CategoryAnalyticsResponse> {
  return sendWithAuth<CategoryAnalyticsResponse>(tokenOrRequester, '/api/v1/analytics/categories', {
    query,
  });
}

export function fetchMonthlyAnalytics(
  months: number,
  tokenOrRequester: string | AuthedRequester,
): Promise<MonthlyAnalyticsResponse> {
  return sendWithAuth<MonthlyAnalyticsResponse>(tokenOrRequester, '/api/v1/analytics/monthly', {
    query: { months },
  });
}

export function exportTransactionsCsvRequest(
  query: TransactionQuery,
  tokenOrRequester: string | AuthedRequester,
): Promise<string> {
  return sendWithAuth<string>(tokenOrRequester, '/api/v1/transactions/export', {
    query,
  });
}

export function importTransactionsCsvRequest(
  formData: FormData,
  tokenOrRequester: string | AuthedRequester,
): Promise<TransactionImportResult> {
  return sendWithAuth<TransactionImportResult>(tokenOrRequester, '/api/v1/transactions/import', {
    method: 'POST',
    formData,
  });
}

export function fetchBudgets(
  month: string | undefined,
  tokenOrRequester: string | AuthedRequester,
): Promise<BudgetListResponse> {
  return sendWithAuth<BudgetListResponse>(tokenOrRequester, '/api/v1/budgets', {
    query: month ? { month } : undefined,
  });
}

export function createBudgetRequest(
  input: BudgetCreateInput,
  tokenOrRequester: string | AuthedRequester,
): Promise<BudgetWithSpend> {
  return sendWithAuth<BudgetWithSpend>(tokenOrRequester, '/api/v1/budgets', {
    method: 'POST',
    body: input,
  });
}

export function updateBudgetRequest(
  id: string,
  input: BudgetUpdateInput,
  tokenOrRequester: string | AuthedRequester,
): Promise<BudgetWithSpend> {
  return sendWithAuth<BudgetWithSpend>(tokenOrRequester, `/api/v1/budgets/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: input,
  });
}

export function deleteBudgetRequest(
  id: string,
  tokenOrRequester: string | AuthedRequester,
): Promise<void> {
  return sendWithAuth<void>(tokenOrRequester, `/api/v1/budgets/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function fetchRecurringTransactions(
  isActive?: boolean,
  tokenOrRequester?: string | AuthedRequester,
): Promise<RecurringTransaction[]> {
  return sendWithAuth<RecurringTransaction[]>(tokenOrRequester, '/api/v1/recurring', {
    query: isActive !== undefined ? { is_active: isActive } : undefined,
  });
}

export function createRecurringRequest(
  input: RecurringCreateInput,
  tokenOrRequester?: string | AuthedRequester,
): Promise<RecurringTransaction> {
  return sendWithAuth<RecurringTransaction>(tokenOrRequester, '/api/v1/recurring', {
    method: 'POST',
    body: input,
  });
}

export function updateRecurringRequest(
  id: string,
  input: RecurringUpdateInput,
  tokenOrRequester?: string | AuthedRequester,
): Promise<RecurringTransaction> {
  return sendWithAuth<RecurringTransaction>(
    tokenOrRequester,
    `/api/v1/recurring/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: input,
    },
  );
}

export function deleteRecurringRequest(
  id: string,
  tokenOrRequester?: string | AuthedRequester,
): Promise<void> {
  return sendWithAuth<void>(tokenOrRequester, `/api/v1/recurring/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function processRecurringRequest(
  targetDate?: string,
  tokenOrRequester?: string | AuthedRequester,
): Promise<RecurringProcessResult> {
  return sendWithAuth<RecurringProcessResult>(tokenOrRequester, '/api/v1/recurring/process', {
    method: 'POST',
    query: targetDate ? { target_date: targetDate } : undefined,
  });
}

