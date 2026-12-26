import { create } from 'zustand';

export interface AuthUser {
  id: string;
  email: string;
  emailVerifiedAt: string | null;
  createdAt?: string;
  profile?: { displayName: string; locale: string; handle?: string | null; bio?: string | null; avatarKey?: string | null; coverKey?: string | null } | null;
}

interface AuthState {
  accessToken: string | null;
  csrfToken: string | null;
  user: AuthUser | null;
  initialized: boolean;
  setInitialized: (initialized: boolean) => void;
  setTokens: (accessToken: string, csrfToken: string) => void;
  setUser: (user: AuthUser | null) => void;
  clear: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  csrfToken: null,
  user: null,
  initialized: false,
  setInitialized: (initialized) => set({ initialized }),
  setTokens: (accessToken, csrfToken) => set({ accessToken, csrfToken }),
  setUser: (user) => set({ user }),
  clear: () => set({ accessToken: null, csrfToken: null, user: null })
}));
