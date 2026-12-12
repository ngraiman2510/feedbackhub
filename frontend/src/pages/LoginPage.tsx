import { useLocation } from 'react-router-dom';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { FormAlert } from '@/components/auth/FormAlert';
import { GoogleLoginButton } from '@/components/auth/GoogleLoginButton';
import { LoginForm } from '@/components/auth/LoginForm';
import { OrDivider } from '@/components/auth/OrDivider';
import { TextLink } from '@/components/auth/TextLink';
import { getReturnTo } from '@/lib/returnTo';

const wasPasswordReset = (state: unknown): boolean =>
  typeof state === 'object' &&
  state !== null &&
  'passwordWasReset' in state &&
  state.passwordWasReset === true;

export default function LoginPage() {
  const { state } = useLocation();
  return (
    <AuthLayout
      title="Log in"
      description="Welcome back. Your feedback is waiting."
      hasShowcase
      footer={
        <>
          New here?{' '}
          <TextLink to="/register" state={{ from: getReturnTo(state) }}>
            Create an account
          </TextLink>
        </>
      }
    >
      {wasPasswordReset(state) && (
        <FormAlert status="success">
          Your password has been changed. Log in with the new one.
        </FormAlert>
      )}
      <LoginForm />
      <OrDivider />
      <GoogleLoginButton />
    </AuthLayout>
  );
}
