import { chakra, Stack } from '@chakra-ui/react';
import { useState, type FormEvent } from 'react';
import { AnimatedInput } from '@/components/ui/AnimatedInput';
import { GradientButton } from '@/components/ui/GradientButton';
import { useUpdateProfile } from '@/hooks/useAuthMutations';
import { toaster } from '@/lib/toaster';
import { getErrorMessage, getFieldErrors } from '@/services/api';
import type { User } from '@/types';
import { FormAlert } from './FormAlert';

const MAX_NAME_LENGTH = 100;

interface ProfileFormProps {
  user: User;
}

export function ProfileForm({ user }: ProfileFormProps) {
  const [fullName, setFullName] = useState(user.full_name ?? '');
  const { mutate, isPending, error } = useUpdateProfile();
  const nameError = getFieldErrors(error).full_name;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    mutate(
      { full_name: fullName.trim() || null },
      {
        onSuccess: (saved) => {
          setFullName(saved.full_name ?? '');
          toaster.success({ title: 'Your profile is saved' });
        },
      },
    );
  };

  return (
    <chakra.form noValidate onSubmit={handleSubmit}>
      <Stack gap="5">
        <AnimatedInput
          label="Full name"
          name="full_name"
          autoComplete="name"
          hint="Shown in the menu. Leave it empty to show your email instead."
          maxLength={MAX_NAME_LENGTH}
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          // Typing while saving would be overwritten by the saved name.
          readOnly={isPending}
          error={nameError}
        />
        {error && !nameError && <FormAlert>{getErrorMessage(error)}</FormAlert>}
        <GradientButton alignSelf="flex-start" loading={isPending} loadingText="Saving">
          Save changes
        </GradientButton>
      </Stack>
    </chakra.form>
  );
}
