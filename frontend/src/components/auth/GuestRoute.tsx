import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { LoadingState } from '@/components/ui/LoadingState';
import { useAuth } from '@/hooks/useAuth';
import { getReturnTo } from '@/lib/returnTo';

interface GuestRouteProps {
  children: ReactNode;
}

/**
 * For login and registration. As soon as a user is set, it opens the page they first wanted,
 * so the login page does not need to navigate after `login()`.
 */
export function GuestRoute({ children }: GuestRouteProps) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <LoadingState />;
  if (user) return <Navigate to={getReturnTo(location.state)} replace />;
  return <>{children}</>;
}
