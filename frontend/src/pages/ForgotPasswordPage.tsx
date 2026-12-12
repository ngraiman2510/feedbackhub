import { Button, Stack, Text } from '@chakra-ui/react';
import { useState } from 'react';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { ForgotPasswordForm } from '@/components/auth/ForgotPasswordForm';
import { TextLink } from '@/components/auth/TextLink';
import { useAuth } from '@/hooks/useAuth';

export default function ForgotPasswordPage() {
  const { user } = useAuth();
  const [sentTo, setSentTo] = useState<string | null>(null);

  // The profile page links here too, and /login is closed to someone who is logged in.
  const footer = user ? (
    <TextLink to="/profile">Back to your profile</TextLink>
  ) : (
    <TextLink to="/login">Back to login</TextLink>
  );

  if (sentTo !== null) {
    return (
      <AuthLayout key="sent" focusTitle title="Check your inbox" footer={footer}>
        <Stack gap="4">
          {/* The same for every address, so this page never reveals who has an account. */}
          <Text overflowWrap="anywhere">
            If <strong>{sentTo}</strong> has an account, a link to choose a new password is on its
            way. The link works once and expires soon.
          </Text>
          <Text color="fg.muted">
            Nothing after a few minutes? Look in your spam folder, or check that you used the right
            address.
          </Text>
          <Button variant="outline" size="lg" borderRadius="full" onClick={() => setSentTo(null)}>
            Use another email
          </Button>
        </Stack>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      key="request"
      title="Forgot password"
      description="Enter your email and we will send you a link to choose a new one."
      footer={footer}
    >
      <ForgotPasswordForm onSent={setSentTo} />
    </AuthLayout>
  );
}
