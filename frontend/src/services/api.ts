import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { clearTokens, getAccessToken, getRefreshToken, setTokens } from '@/lib/tokens';
import type { AuthTokens, ValidationErrorItem } from '@/types';

const BASE_URL = `${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/api/v1`;

// A 401 from these means "wrong credentials" or "token rejected", so refreshing cannot help.
const NO_REFRESH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/google',
];

interface RetriableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

const api = axios.create({ baseURL: BASE_URL, withCredentials: true, timeout: 30_000 });

api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// --- Session expiry -------------------------------------------------------------------------
// AuthProvider listens for this and clears the user, and ProtectedRoute then shows /login.
// Public pages stay open, so an old token never pulls a customer away from a form.

type SessionExpiredListener = () => void;
const sessionExpiredListeners = new Set<SessionExpiredListener>();

export function onSessionExpired(listener: SessionExpiredListener): () => void {
  sessionExpiredListeners.add(listener);
  return () => {
    sessionExpiredListeners.delete(listener);
  };
}

function expireSession(): void {
  clearTokens();
  sessionExpiredListeners.forEach((listener) => listener());
}

// --- Token refresh --------------------------------------------------------------------------

/** True when the server turned the token down, rather than being unreachable or overloaded. */
function isRejection(error: unknown): boolean {
  const status = axios.isAxiosError(error) ? error.response?.status : undefined;
  return status !== undefined && status >= 400 && status < 500 && status !== 429;
}

async function requestNewTokens(staleToken: string | null): Promise<string> {
  const current = getAccessToken();
  // Another request or browser tab already refreshed.
  if (current && current !== staleToken) return current;

  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    expireSession();
    throw new Error('Your session has expired. Please log in again.');
  }
  try {
    const { data } = await axios.post<AuthTokens>(
      `${BASE_URL}/auth/refresh`,
      { refresh_token: refreshToken },
      { withCredentials: true, timeout: 30_000 },
    );
    // Someone logged out, or logged in again, while the request was running.
    if (getRefreshToken() !== refreshToken) throw new Error('The session changed. Please retry.');
    setTokens(data);
    return data.access_token;
  } catch (error) {
    if (isRejection(error) && getRefreshToken() === refreshToken) expireSession();
    throw error;
  }
}

let pendingRefresh: Promise<string> | null = null;

/**
 * Refresh tokens are single use, so simultaneous 401s share one request. The browser lock
 * extends that to other open tabs, which share the same stored tokens.
 */
export function refreshAccessToken(staleToken: string | null): Promise<string> {
  pendingRefresh ??= (
    'locks' in navigator
      ? navigator.locks.request('feedbackhub-token-refresh', () => requestNewTokens(staleToken))
      : requestNewTokens(staleToken)
  ).finally(() => {
    pendingRefresh = null;
  });
  return pendingRefresh;
}

function canRefresh(config: RetriableConfig | undefined): config is RetriableConfig {
  if (!config || config._retry || !config.headers.Authorization) return false;
  const path = config.url ?? '';
  return !NO_REFRESH_PATHS.some((prefix) => path.startsWith(prefix));
}

api.interceptors.response.use(undefined, async (error: unknown) => {
  if (!(error instanceof AxiosError) || error.response?.status !== 401) throw error;
  const config: RetriableConfig | undefined = error.config;
  if (!canRefresh(config)) throw error;

  config._retry = true;
  const staleToken = String(config.headers.Authorization).replace('Bearer ', '');
  try {
    await refreshAccessToken(staleToken);
  } catch {
    throw error;
  }
  return api(config);
});

// --- Errors ---------------------------------------------------------------------------------

function getDetail(error: unknown): unknown {
  if (!axios.isAxiosError(error)) return undefined;
  const data: unknown = error.response?.data;
  return typeof data === 'object' && data !== null && 'detail' in data ? data.detail : undefined;
}

function isValidationItem(value: unknown): value is ValidationErrorItem {
  return (
    typeof value === 'object' &&
    value !== null &&
    'msg' in value &&
    typeof value.msg === 'string' &&
    'loc' in value &&
    Array.isArray(value.loc)
  );
}

function getValidationItems(error: unknown): ValidationErrorItem[] {
  const detail = getDetail(error);
  return Array.isArray(detail) ? detail.filter(isValidationItem) : [];
}

const cleanMessage = (message: string): string => message.replace(/^Value error, /, '');

function toFieldName({ loc }: ValidationErrorItem): string {
  return loc.filter((part) => part !== 'body' && part !== 'query' && part !== 'path').join('.');
}

/** A message that can be shown to the user for anything thrown by `api`. */
export function getErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.',
): string {
  const detail = getDetail(error);
  if (typeof detail === 'string' && detail) return detail;

  const items = getValidationItems(error);
  if (items.length > 0) {
    return items
      .map((item) => {
        const name = toFieldName(item).split('.').pop()?.replaceAll('_', ' ');
        const message = cleanMessage(item.msg);
        return name && !/^\d+$/.test(name)
          ? `${name.charAt(0).toUpperCase()}${name.slice(1)}: ${message}`
          : message;
      })
      .join('. ');
  }

  if (axios.isAxiosError(error)) {
    if (!error.response) return 'Could not reach the server. Check your connection and try again.';
    if (error.response.status === 429) return 'Too many attempts. Wait a moment and try again.';
  }
  return fallback;
}

/** The `code` from a `{"detail", "code"}` error, for handling specific cases. */
export function getErrorCode(error: unknown): string | null {
  if (!axios.isAxiosError(error)) return null;
  const data: unknown = error.response?.data;
  return typeof data === 'object' && data !== null && 'code' in data && typeof data.code === 'string'
    ? data.code
    : null;
}

/** FastAPI 422 messages keyed by field path, such as `email` or `fields.0.label`. */
export function getFieldErrors(error: unknown): Record<string, string> {
  return Object.fromEntries(
    getValidationItems(error).map((item) => [toFieldName(item), cleanMessage(item.msg)]),
  );
}

export default api;
