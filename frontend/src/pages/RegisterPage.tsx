import { useLocation } from 'react-router-dom';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { GoogleLoginButton } from '@/components/auth/GoogleLoginButton';
import { OrDivider } from '@/components/auth/OrDivider';
import { RegisterForm } from '@/components/auth/RegisterForm';
import { TextLink } from '@/components/auth/TextLink';
import { getReturnTo } from '@/lib/returnTo';

export default function RegisterPage() {
  const { state } = useLocation();
  return (
    <AuthLayout
      title="Create your account"
      description="Your customers never need one. This is just for you."
      hasShowcase
      footer={
        <>
          Already have an account?{' '}
          <TextLink to="/login" state={{ from: getReturnTo(state) }}>
            Log in
          </TextLink>
        </>
      }
    >
      <RegisterForm />
      <OrDivider />
      <GoogleLoginButton />
    </AuthLayout>
  );
}
