import { chakra, Stack } from '@chakra-ui/react';
import { useMutation } from '@tanstack/react-query';
import axios from 'axios';
import { useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatedInput } from '@/components/ui/AnimatedInput';
import { GradientButton } from '@/components/ui/GradientButton';
import { useAuth } from '@/hooks/useAuth';
import { getReturnTo } from '@/lib/returnTo';
import { getErrorMessage, getFieldErrors } from '@/services/api';
import { FormAlert } from './FormAlert';
import { PasswordInput } from './PasswordInput';
import { TextLink } from './TextLink';
import { focusFirstError, getEmailError, getNewPasswordError, PASSWORD_HINT } from './validation';

const MAX_NAME_LENGTH = 100;

interface RegisterErrorProps {
  error: unknown;
}

function RegisterError({ error }: RegisterErrorProps) {
  const location = useLocation();
  const logInLink = (
    <TextLink to="/login" state={{ from: getReturnTo(location.state) }}>
      Log in
    </TextLink>
  );

  // `register` also logs in. If only that second step failed, the account exists, and
  // submitting this form again would wrongly say that the email is taken.
  if (axios.isAxiosError(error) && error.config?.url !== '/auth/register') {
    return <FormAlert>Your account is ready, but we could not log you in. {logInLink} to continue.</FormAlert>;
  }
  if (axios.isAxiosError(error) && error.response?.status === 409) {
    return <FormAlert>An account with this email already exists. {logInLink} instead.</FormAlert>;
  }
  return <FormAlert>{getErrorMessage(error)}</FormAlert>;
}

/** Creates the account and logs in. GuestRoute then leaves the page. */
export function RegisterForm() {
  const { register } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { mutate, isPending, error } = useMutation({
    mutationFn: () =>
      register({ email: email.trim(), password, full_name: fullName.trim() || undefined }),
  });

  const errors = { email: getEmailError(email), password: getNewPasswordError(password) };
  const serverErrors = getFieldErrors(error);
  const hasFieldError = 'email' in serverErrors || 'password' in serverErrors;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setHasSubmitted(true);
    if (!focusFirstError(event.currentTarget, errors)) mutate();
  };

  return (
    <chakra.form noValidate onSubmit={handleSubmit}>
      <Stack gap="5">
        <AnimatedInput
          label="Name (optional)"
          name="full_name"
          autoComplete="name"
          maxLength={MAX_NAME_LENGTH}
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          error={serverErrors.full_name}
        />
        <AnimatedInput
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={hasSubmitted ? (errors.email ?? serverErrors.email) : undefined}
        />
        <PasswordInput
          label="Password"
          name="password"
          autoComplete="new-password"
          hint={PASSWORD_HINT}
          value={password}
          onChange={setPassword}
          error={hasSubmitted ? (errors.password ?? serverErrors.password) : undefined}
        />
        {error && !hasFieldError && <RegisterError error={error} />}
        <GradientButton width="full" loading={isPending} loadingText="Creating your account">
          Create account
        </GradientButton>
      </Stack>
    </chakra.form>
  );
}
