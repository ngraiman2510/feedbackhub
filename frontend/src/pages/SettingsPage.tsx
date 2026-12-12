import { Box, Heading, Stack, Text } from '@chakra-ui/react';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { ColorModeSetting } from '@/components/settings/ColorModeSetting';
import { DefaultProjectSetting } from '@/components/settings/DefaultProjectSetting';
import { useAuth } from '@/hooks/useAuth';

export default function SettingsPage() {
  const { user } = useAuth();
  return (
    <PageWrapper title="Settings">
      <Stack gap="6" maxW="3xl">
        <Box>
          <Heading as="h1" size="3xl" mb="2">
            Settings
          </Heading>
          <Text color="fg.muted">
            These choices are saved in this browser, so other devices keep their own.
          </Text>
        </Box>
        <ColorModeSetting />
        {user && <DefaultProjectSetting key={user.id} userId={user.id} />}
      </Stack>
    </PageWrapper>
  );
}
