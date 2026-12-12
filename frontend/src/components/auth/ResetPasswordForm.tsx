import { chakra, Stack } from '@chakra-ui/react';
import { useState, type FormEvent } from 'react';
import { GradientButton } from '@/components/ui/GradientButton';
import { useResetPassword } from '@/hooks/useAuthMutations';
import { getErrorCode, getErrorMessage, getFieldErrors } from '@/services/api';
import { FormAlert } from './FormAlert';
import { PasswordInput } from './PasswordInput';
import { focusFirstError, getNewPasswordError, PASSWORD_HINT } from './validation';

interface ResetPasswordFormProps {
  token: string;
  onSuccess: () => void;
  /** The link has expired, was used, or was replaced by a newer one. */
  onInvalidToken: () => void;
}

export function ResetPasswordForm({ token, onSuccess, onInvalidToken }: ResetPasswordFormProps) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { mutate, isPending, error } = useResetPassword();

  const errors = {
    password: getNewPasswordError(password),
    confirmation: confirmation === password ? undefined : 'The two passwords are different.',
  };
  const serverPasswordError = getFieldErrors(error).password;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setHasSubmitted(true);
    if (focusFirstError(event.currentTarget, errors)) return;
    mutate(
      { token, password },
      {
        onSuccess,
        onError: (failure) => {
          if (getErrorCode(failure) === 'INVALID_RESET_TOKEN') onInvalidToken();
        },
      },
    );
  };

  return (
    <chakra.form noValidate onSubmit={handleSubmit}>
      <Stack gap="5">
        <PasswordInput
          label="New password"
          name="password"
          autoComplete="new-password"
          hint={PASSWORD_HINT}
          value={password}
          onChange={setPassword}
          error={hasSubmitted ? (errors.password ?? serverPasswordError) : undefined}
        />
        <PasswordInput
          label="Confirm new password"
          name="confirmation"
          autoComplete="new-password"
          value={confirmation}
          onChange={setConfirmation}
          error={hasSubmitted ? errors.confirmation : undefined}
        />
        {error && !serverPasswordError && <FormAlert>{getErrorMessage(error)}</FormAlert>}
        <GradientButton width="full" loading={isPending} loadingText="Saving your password">
          Save new password
        </GradientButton>
      </Stack>
    </chakra.form>
  );
}
