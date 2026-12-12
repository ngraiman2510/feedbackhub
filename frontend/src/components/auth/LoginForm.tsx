import { Box, chakra, Stack } from '@chakra-ui/react';
import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { AnimatedInput } from '@/components/ui/AnimatedInput';
import { GradientButton } from '@/components/ui/GradientButton';
import { useAuth } from '@/hooks/useAuth';
import { getErrorMessage } from '@/services/api';
import { FormAlert } from './FormAlert';
import { PasswordInput } from './PasswordInput';
import { TextLink } from './TextLink';
import { focusFirstError, getEmailError } from './validation';

/** GuestRoute leaves the page once the login succeeds. */
export function LoginForm() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { mutate, isPending, error } = useMutation({
    mutationFn: () => login(email.trim(), password),
  });

  const errors = {
    email: getEmailError(email),
    password: password ? undefined : 'Enter your password.',
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setHasSubmitted(true);
    if (!focusFirstError(event.currentTarget, errors)) mutate();
  };

  return (
    <chakra.form noValidate onSubmit={handleSubmit}>
      <Stack gap="5">
        <AnimatedInput
          label="Email"
          type="email"
          name="email"
          autoComplete="username"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={hasSubmitted ? errors.email : undefined}
        />
        <Stack gap="2">
          <PasswordInput
            label="Password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={setPassword}
            error={hasSubmitted ? errors.password : undefined}
          />
          <Box alignSelf="flex-end" textStyle="sm">
            <TextLink to="/forgot-password">Forgot password?</TextLink>
          </Box>
        </Stack>
        {error && <FormAlert>{getErrorMessage(error)}</FormAlert>}
        <GradientButton width="full" loading={isPending} loadingText="Logging in">
          Log in
        </GradientButton>
      </Stack>
    </chakra.form>
  );
}
