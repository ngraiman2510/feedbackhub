import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { ResetPasswordForm } from '@/components/auth/ResetPasswordForm';
import { GradientButton } from '@/components/ui/GradientButton';
import type { LoginLocationState } from '@/types/auth';

/** The emailed link is /reset-password#token=..., which keeps the token out of server logs. */
const readToken = (hash: string): string | null =>
  new URLSearchParams(hash.slice(1)).get('token') || null;

export default function ResetPasswordPage() {
  const { hash, pathname } = useLocation();
  const navigate = useNavigate();
  const linkToken = readToken(hash);
  // Kept only in memory once it has left the address bar.
  const [token, setToken] = useState(linkToken);
  const [isInvalid, setIsInvalid] = useState(false);

  // A second link opened in the same tab changes the address without reloading the page.
  if (linkToken !== null && linkToken !== token) {
    setToken(linkToken);
    setIsInvalid(false);
  }

  useEffect(() => {
    if (linkToken !== null) void navigate(pathname, { replace: true });
  }, [linkToken, navigate, pathname]);

  const handleSuccess = () => {
    const state: LoginLocationState = { passwordWasReset: true };
    void navigate('/login', { replace: true, state });
  };

  if (token === null || isInvalid) {
    return (
      <AuthLayout
        key="invalid"
        focusTitle={isInvalid}
        title={isInvalid ? 'This link no longer works' : 'Open the link from your email'}
        description={
          isInvalid
            ? 'Reset links expire, work only once, and stop working when you ask for a newer one.'
            : 'This page needs the full reset link. Open it from the email again, or ask for a new one.'
        }
      >
        <GradientButton asChild width="full">
          <Link to="/forgot-password">Get a new link</Link>
        </GradientButton>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      key="form"
      title="Choose a new password"
      description="Saving it logs you out everywhere, so you can log in again with the new one."
    >
      <ResetPasswordForm
        key={token}
        token={token}
        onSuccess={handleSuccess}
        onInvalidToken={() => setIsInvalid(true)}
      />
    </AuthLayout>
  );
}
