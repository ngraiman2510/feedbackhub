import { Box, Heading, Stack, Text } from '@chakra-ui/react';
import { ProfileForm } from '@/components/auth/ProfileForm';
import { TextLink } from '@/components/auth/TextLink';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { GlassCard } from '@/components/ui/GlassCard';
import { LoadingState } from '@/components/ui/LoadingState';
import { useAuth } from '@/hooks/useAuth';

export default function ProfilePage() {
  const { user } = useAuth();
  // ProtectedRoute loads the user first and handles errors, so this is only a safeguard.
  if (!user) return <LoadingState />;

  const usesGoogle = user.oauth_provider === 'google';

  return (
    <PageWrapper title="Profile">
      <Stack gap="8" maxW="2xl">
        <Heading as="h1" size="3xl">
          Profile
        </Heading>

        <GlassCard interactive={false}>
          <ProfileForm key={user.id} user={user} />
        </GlassCard>

        <GlassCard interactive={false}>
          <Stack gap="5">
            <Heading as="h2" size="lg">
              How you log in
            </Heading>
            <Stack as="dl" gap="4">
              <Box>
                <Text as="dt" textStyle="sm" color="fg.muted">
                  Email
                </Text>
                <Text as="dd" fontWeight="medium" overflowWrap="anywhere">
                  {user.email}
                </Text>
              </Box>
              <Box>
                <Text as="dt" textStyle="sm" color="fg.muted">
                  Method
                </Text>
                <Text as="dd" fontWeight="medium">
                  {usesGoogle ? 'Google' : 'Email and password'}
                </Text>
              </Box>
            </Stack>
            <Text color="fg.muted">
              {usesGoogle
                ? 'You can also use a password with this email. To set or change it, '
                : 'To change your password, '}
              <TextLink to="/forgot-password">get a link by email</TextLink>.
            </Text>
          </Stack>
        </GlassCard>
      </Stack>
    </PageWrapper>
  );
}
