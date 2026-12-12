import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import axios from 'axios';
import { clearTokens, getAccessToken, getRefreshToken, setTokens } from '@/lib/tokens';
import api, { onSessionExpired, refreshAccessToken } from '@/services/api';
import type { AuthTokens, User } from '@/types';

export interface RegisterInput {
  email: string;
  password: string;
  full_name?: string | null;
}

export interface AuthContextType {
  user: User | null;
  /** True only while the saved session is checked on first load. */
  isLoading: boolean;
  /** True after a deliberate logout, so ProtectedRoute does not remember the page. */
  hasLoggedOut: boolean;
  login: (email: string, password: string) => Promise<void>;
  /** Creates the account, then logs in. */
  register: (input: RegisterInput) => Promise<void>;
  /** For flows that already have tokens, such as the Google callback. */
  loginWithTokens: (tokens: AuthTokens) => Promise<void>;
  logout: () => Promise<void>;
  /** Reloads the user, for example after a profile update. */
  refreshUser: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

async function fetchUser(): Promise<User> {
  const { data } = await api.get<User>('/auth/me');
  return data;
}

/** Best effort: the local session ends even if the server cannot be reached. */
async function revokeSession(): Promise<void> {
  const revoke = () => api.post('/auth/logout', { refresh_token: getRefreshToken() });
  try {
    await revoke();
  } catch (error) {
    if (!axios.isAxiosError(error) || error.response?.status !== 401) return;
    // The access token had expired. Rotate it, then revoke the new refresh token.
    try {
      await refreshAccessToken(getAccessToken());
      await revoke();
    } catch {
      // Nothing left to revoke.
    }
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(() => getAccessToken() !== null);

  const [hasLoggedOut, setHasLoggedOut] = useState(false);

  // Goes up whenever a session starts or ends, so a slow /auth/me response from an earlier
  // session cannot bring its user back.
  const sessionId = useRef(0);

  const endSession = useCallback(() => {
    sessionId.current += 1;
    clearTokens();
    setUser(null);
    setIsLoading(false);
    // Cached data belongs to the previous user.
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => onSessionExpired(endSession), [endSession]);

  useEffect(() => {
    if (getAccessToken() === null) return;
    let isCurrent = true;
    const session = sessionId.current;
    fetchUser()
      .then((loaded) => {
        if (isCurrent && sessionId.current === session) setUser(loaded);
      })
      .catch(() => undefined)
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, []);

  const loginWithTokens = useCallback(
    async (tokens: AuthTokens) => {
      sessionId.current += 1;
      queryClient.clear();
      setTokens(tokens);
      try {
        setUser(await fetchUser());
        setHasLoggedOut(false);
        setIsLoading(false);
      } catch (error) {
        endSession();
        throw error;
      }
    },
    [endSession, queryClient],
  );

  const login = useCallback(
    async (email: string, password: string) => {
      // The login endpoint takes form-encoded data with the email as `username`.
      const form = new URLSearchParams({ username: email, password });
      const { data } = await api.post<AuthTokens>('/auth/login', form);
      await loginWithTokens(data);
    },
    [loginWithTokens],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      await api.post('/auth/register', input);
      await login(input.email, input.password);
    },
    [login],
  );

  const logout = useCallback(async () => {
    await revokeSession();
    setHasLoggedOut(true);
    endSession();
  }, [endSession]);

  const refreshUser = useCallback(async () => {
    const session = sessionId.current;
    const loaded = await fetchUser();
    if (sessionId.current === session) setUser(loaded);
  }, []);

  const value = useMemo<AuthContextType>(
    () => ({
      user,
      isLoading,
      hasLoggedOut,
      login,
      register,
      loginWithTokens,
      logout,
      refreshUser,
    }),
    [user, isLoading, hasLoggedOut, login, register, loginWithTokens, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
