import { chakra, Stack } from '@chakra-ui/react';
import axios from 'axios';
import { useState, type FormEvent } from 'react';
import { AnimatedInput } from '@/components/ui/AnimatedInput';
import { GradientButton } from '@/components/ui/GradientButton';
import { useRequestPasswordReset } from '@/hooks/useAuthMutations';
import { getErrorMessage, getFieldErrors } from '@/services/api';
import { FormAlert } from './FormAlert';
import { focusFirstError, getEmailError } from './validation';

function describeError(error: unknown): string {
  if (axios.isAxiosError(error) && error.response?.status === 429) {
    return 'You have asked for several reset links in a short time. Wait an hour, then try again. An earlier email may already be in your inbox or spam folder.';
  }
  return getErrorMessage(error);
}

interface ForgotPasswordFormProps {
  /** Called with the address after every accepted request, whether or not it has an account. */
  onSent: (email: string) => void;
}

export function ForgotPasswordForm({ onSent }: ForgotPasswordFormProps) {
  const [email, setEmail] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { mutate, isPending, error } = useRequestPasswordReset();

  const emailError = getEmailError(email);
  const serverEmailError = getFieldErrors(error).email;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setHasSubmitted(true);
    if (focusFirstError(event.currentTarget, { email: emailError })) return;
    const address = email.trim();
    mutate(address, { onSuccess: () => onSent(address) });
  };

  return (
    <chakra.form noValidate onSubmit={handleSubmit}>
      <Stack gap="5">
        <AnimatedInput
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={hasSubmitted ? (emailError ?? serverEmailError) : undefined}
        />
        {error && !serverEmailError && <FormAlert>{describeError(error)}</FormAlert>}
        <GradientButton width="full" loading={isPending} loadingText="Sending the link">
          Send reset link
        </GradientButton>
      </Stack>
    </chakra.form>
  );
}
