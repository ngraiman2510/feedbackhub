import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { LoadingState } from '@/components/ui/LoadingState';
import { useAuth } from '@/hooks/useAuth';

interface ProtectedRouteProps {
  children: ReactNode;
}

/** Sends visitors to /login and remembers the page they wanted in `location.state.from`. */
export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { user, isLoading, hasLoggedOut } = useAuth();
  const { pathname, search, hash } = useLocation();

  if (isLoading) return <LoadingState />;
  if (!user) {
    const state = hasLoggedOut ? null : { from: `${pathname}${search}${hash}` };
    return <Navigate to="/login" replace state={state} />;
  }
  return <>{children}</>;
}
