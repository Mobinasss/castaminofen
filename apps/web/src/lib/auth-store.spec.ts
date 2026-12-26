import { beforeEach, describe, expect, it } from 'vitest';
import { useAuthStore } from './auth-store';

describe('in-memory authentication store', () => {
  beforeEach(() => {
    useAuthStore.getState().clear();
    useAuthStore.getState().setInitialized(false);
  });

  it('keeps access and CSRF tokens in the runtime store', () => {
    useAuthStore.getState().setTokens('access-token', 'csrf-token');
    expect(useAuthStore.getState().accessToken).toBe('access-token');
    expect(useAuthStore.getState().csrfToken).toBe('csrf-token');
  });

  it('clears credentials and user data on logout', () => {
    useAuthStore.getState().setTokens('access-token', 'csrf-token');
    useAuthStore.getState().setUser({ id: 'user_1', email: 'listener@example.com', emailVerifiedAt: null });
    useAuthStore.getState().clear();
    expect(useAuthStore.getState().accessToken).toBeNull();
    expect(useAuthStore.getState().csrfToken).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('tracks bootstrap readiness independently of authentication state', () => {
    useAuthStore.getState().setInitialized(true);
    expect(useAuthStore.getState().initialized).toBe(true);
    expect(useAuthStore.getState().user).toBeNull();
  });
});
