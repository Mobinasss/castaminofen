import { useAuthStore, type AuthUser } from './auth-store';

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');

type SessionResponse = { accessToken: string; expiresIn: number; sessionExpiresAt: string; user?: AuthUser };

class ApiRequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); this.name = 'ApiRequestError'; }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const response = await fetch(`${API_BASE}${path}`, { ...init, credentials: 'include', headers });
  const payload = await response.json().catch(() => null) as { data?: T; error?: { message?: string; details?: string[] } } | null;
  if (!response.ok) {
    const message = payload?.error?.details?.join('، ') || payload?.error?.message;
    throw new ApiRequestError(message || `Request failed (${response.status})`, response.status);
  }
  return payload?.data as T;
}

export async function fetchCsrfToken(): Promise<string> {
  const result = await request<{ csrfToken: string }>('/auth/csrf', { method: 'GET' });
  return result.csrfToken;
}

export async function login(email: string, password: string): Promise<AuthUser> {
  const result = await request<SessionResponse & { user: AuthUser }>('/auth/login', {
    method: 'POST', body: JSON.stringify({ email, password })
  });
  const csrfToken = await fetchCsrfToken();
  useAuthStore.getState().setTokens(result.accessToken, csrfToken);
  useAuthStore.getState().setUser(result.user);
  return result.user;
}

export async function register(email: string, password: string, displayName: string, locale: 'en' | 'fa'): Promise<AuthUser> {
  const result = await request<SessionResponse & { user: AuthUser }>('/auth/register', {
    method: 'POST', body: JSON.stringify({ email, password, displayName, locale })
  });
  const csrfToken = await fetchCsrfToken();
  useAuthStore.getState().setTokens(result.accessToken, csrfToken);
  useAuthStore.getState().setUser(result.user);
  return result.user;
}

let restorePromise: Promise<void> | null = null;

export function restoreSession(): Promise<void> {
  if (restorePromise) return restorePromise;
  restorePromise = (async () => {
  try {
    const accessToken = await refreshAccessToken();
    const user = await request<AuthUser>('/auth/me', { headers: { Authorization: `Bearer ${accessToken}` } });
    useAuthStore.getState().setUser(user);
  } catch {
    useAuthStore.getState().clear();
  } finally {
    useAuthStore.getState().setInitialized(true);
  }
  })();
  return restorePromise;
}


let refreshPromise: Promise<string> | null = null;

async function performRefresh(): Promise<string> {
  const csrfToken = await fetchCsrfToken();
  const result = await request<SessionResponse>('/auth/refresh', {
    method: 'POST', headers: { 'X-CSRF-Token': csrfToken }
  });
  useAuthStore.getState().setTokens(result.accessToken, csrfToken);
  return result.accessToken;
}

export function refreshAccessToken(): Promise<string> {
  if (refreshPromise) return refreshPromise;
  const lockManager = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  const task: Promise<string> = (async () => {
    if (lockManager) {
      // Keep the lock callback's result void; carry the refreshed token through
      // the enclosing promise to avoid DOM LockManager overload inference
      // producing Promise<Promise<string>> under strict TypeScript settings.
      let refreshedToken: string | null = null;
      await lockManager.request('castaminofen-auth-refresh', async () => {
        refreshedToken = await performRefresh();
      });
      if (refreshedToken === null) {
        throw new Error('Auth refresh lock completed without a token');
      }
      return refreshedToken;
    }
    return await performRefresh();
  })();
  refreshPromise = task.finally(() => { refreshPromise = null; });
  return refreshPromise;
}

export async function authenticatedRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const currentToken = useAuthStore.getState().accessToken;
  if (!currentToken) throw new Error('Authentication required');
  const makeRequest = (token: string) => {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    return request<T>(path, { ...init, headers });
  };
  try {
    return await makeRequest(currentToken);
  } catch (error) {
    if (!(error instanceof ApiRequestError) || error.status !== 401) throw error;
    try {
      const refreshed = await refreshAccessToken();
      return await makeRequest(refreshed);
    } catch (refreshError) {
      useAuthStore.getState().clear();
      throw refreshError;
    }
  }
}

export async function logout(): Promise<void> {
  try {
    const csrfToken = await fetchCsrfToken();
    await request('/auth/logout', { method: 'POST', headers: { 'X-CSRF-Token': csrfToken } });
  } finally {
    useAuthStore.getState().clear();
  }
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  const result = await authenticatedRequest<SessionResponse>('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const csrfToken = useAuthStore.getState().csrfToken ?? await fetchCsrfToken();
  useAuthStore.getState().setTokens(result.accessToken, csrfToken);
}

export type AccountSession = {
  id: string;
  userAgent: string | null;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  isCurrent: boolean;
};

export function listSessions() {
  return authenticatedRequest<AccountSession[]>('/auth/sessions');
}

export function revokeSession(id: string) {
  return authenticatedRequest<{ revoked: boolean; currentSession: boolean }>(`/auth/sessions/${id}`, { method: 'DELETE' });
}
