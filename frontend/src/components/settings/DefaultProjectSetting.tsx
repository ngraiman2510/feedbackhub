import { Alert, Box, Button, Heading, Link, Text } from '@chakra-ui/react';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { ProjectSelect } from '@/components/analytics/ProjectSelect';
import { ErrorState } from '@/components/ui/ErrorState';
import { GlassCard } from '@/components/ui/GlassCard';
import { LoadingState } from '@/components/ui/LoadingState';
import { useProjectChoices } from '@/hooks/useAnalytics';
import { getDefaultProjectId, setDefaultProjectId } from '@/lib/preferences';

export function DefaultProjectSetting({ userId }: { userId: number }) {
  return (
    <GlassCard as="section" interactive={false}>
      <Heading as="h2" size="lg">
        Default project
      </Heading>
      <Text color="fg.muted" mb="4">
        Choose the project your dashboard opens with.
      </Text>
      <DefaultProjectForm userId={userId} />
    </GlassCard>
  );
}

function DefaultProjectForm({ userId }: { userId: number }) {
  const [savedId, setSavedId] = useState(() => getDefaultProjectId(userId));
  const [hasSaved, setHasSaved] = useState(false);
  const choices = useProjectChoices(savedId);

  const save = (projectId: number | null) => {
    setDefaultProjectId(userId, projectId);
    setSavedId(projectId);
    setHasSaved(true);
  };

  if (choices.isLoading) return <LoadingState label="Loading your projects" />;
  if (choices.error) {
    return (
      <ErrorState
        title="Your projects could not be loaded"
        error={choices.error}
        onRetry={choices.retry}
        isRetrying={choices.isRetrying}
      />
    );
  }
  if (choices.projects.length === 0) {
    return (
      <Text>
        You don’t have any projects yet.{' '}
        <Link asChild color="brand.fg" textDecoration="underline">
          <RouterLink to="/projects">Create your first project</RouterLink>
        </Link>
      </Text>
    );
  }

  return (
    <>
      {choices.isFirstMissing && (
        <Alert.Root status="warning" mb="4">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title fontWeight="normal">
              The project you chose is no longer available, so the dashboard opens with your newest
              one. Choose another below, or keep it that way.
            </Alert.Title>
            <Button
              size="sm"
              variant="outline"
              alignSelf="flex-start"
              mt="2"
              onClick={() => save(null)}
            >
              Keep the newest project
            </Button>
          </Alert.Content>
        </Alert.Root>
      )}
      <Box maxW="sm">
        <ProjectSelect
          label="Open the dashboard with"
          value={choices.wanted}
          projects={choices.projects}
          hasMore={choices.hasMore}
          emptyOption="My newest project"
          onChange={save}
        />
      </Box>
      <Text role="status" textStyle="sm" color="fg.muted" mt="2" minH="5">
        {hasSaved && 'Saved in this browser.'}
      </Text>
    </>
  );
}
