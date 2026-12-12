import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { MeshBackground } from '@/components/layout/MeshBackground';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { GradientButton } from '@/components/ui/GradientButton';
import { LoadingState } from '@/components/ui/LoadingState';
import { useAuth } from '@/hooks/useAuth';
import { consumeReturnTo } from '@/lib/returnTo';
import { getErrorCode, getErrorMessage } from '@/services/api';
import { exchangeGoogleCode } from '@/services/authService';
import type { AuthTokens } from '@/types';
import type { LoginLocationState } from '@/types/auth';

interface Problem {
  title: string;
  message: string;
}

interface Outcome {
  returnTo: string;
  /** Missing when the login worked. */
  problem?: Problem;
}

function describeProblem(error: unknown): Problem {
  const title = 'Google login did not work';
  switch (getErrorCode(error)) {
    case 'EMAIL_NOT_VERIFIED':
      return {
        title,
        message:
          'Google has not verified the email on that account. Verify it with Google first, or log in another way.',
      };
    case 'OAUTH_FAILED':
      return { title, message: 'The login expired or could not be confirmed. Please start again.' };
    default:
      return { title, message: getErrorMessage(error) };
  }
}

async function finishGoogleLogin(
  search: string,
  loginWithTokens: (tokens: AuthTokens) => Promise<void>,
): Promise<Outcome> {
  const returnTo = consumeReturnTo();
  const params = new URLSearchParams(search);
  const code = params.get('code');
  const state = params.get('state');

  if (params.get('error') === 'access_denied') {
    return {
      returnTo,
      problem: {
        title: 'Google login was cancelled',
        message: 'Nothing was changed. You can try again or use your email and password.',
      },
    };
  }
  if (!code || !state) {
    return {
      returnTo,
      problem: {
        title: 'Google login did not finish',
        message: 'Some information from Google is missing. Please start again.',
      },
    };
  }
  try {
    await loginWithTokens(await exchangeGoogleCode({ code, state }));
    return { returnTo };
  } catch (error) {
    return { returnTo, problem: describeProblem(error) };
  }
}

export default function GoogleCallbackPage() {
  const { loginWithTokens } = useAuth();
  const { search, pathname } = useLocation();
  const navigate = useNavigate();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  // Google's code works once, and StrictMode runs effects twice.
  const hasStarted = useRef(false);

  useEffect(() => {
    if (hasStarted.current) return;
    hasStarted.current = true;
    void finishGoogleLogin(search, loginWithTokens).then(setOutcome);
    // Takes the code and state out of the address bar and the browser history.
    void navigate(pathname, { replace: true });
  }, [loginWithTokens, navigate, pathname, search]);

  if (outcome === null) {
    return (
      <PageWrapper title="Signing you in" display="flex">
        <MeshBackground />
        <LoadingState label="Signing you in with Google" />
      </PageWrapper>
    );
  }

  if (!outcome.problem) return <Navigate to={outcome.returnTo} replace />;

  const loginState: LoginLocationState = { from: outcome.returnTo };
  return (
    <AuthLayout focusTitle title={outcome.problem.title} description={outcome.problem.message}>
      <GradientButton asChild width="full">
        <Link to="/login" replace state={loginState}>
          Back to login
        </Link>
      </GradientButton>
    </AuthLayout>
  );
}
