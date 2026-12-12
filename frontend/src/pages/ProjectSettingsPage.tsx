import { Box, Button, Flex, Heading, Stack, Text } from '@chakra-ui/react';
import { FolderX, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { DeleteProjectDialog } from '@/components/projects/DeleteProjectDialog';
import { ProjectForm, type ProjectFormValues } from '@/components/projects/ProjectForm';
import { ProjectLogo } from '@/components/projects/ProjectLogo';
import { PublicPageLink } from '@/components/projects/PublicPageLink';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { LoadingState } from '@/components/ui/LoadingState';
import { useNumericParam } from '@/hooks/useNumericParam';
import { useDeleteProject, useProject, useUpdateProject } from '@/hooks/useProjects';
import { toaster } from '@/lib/toaster';
import { getErrorCode } from '@/services/api';
import type { Project, ProjectUpdate } from '@/types/project';

export default function ProjectSettingsPage() {
  const projectId = useNumericParam('projectId');
  const { data: project, error, isPending, isFetching, refetch } = useProject(projectId);

  const renderContent = () => {
    if (projectId === null || getErrorCode(error) === 'NOT_FOUND') return <ProjectNotFound />;
    if (isPending) return <LoadingState label="Loading project settings" />;
    if (!project) {
      return (
        <ErrorState
          title="The project could not be loaded"
          error={error}
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      );
    }
    // The key gives each project a fresh form.
    return <ProjectSettings key={project.id} project={project} />;
  };

  return (
    <PageWrapper
      title={project ? `${project.name} settings` : 'Project settings'}
      display="flex"
      flexDirection="column"
      maxW="3xl"
    >
      {renderContent()}
    </PageWrapper>
  );
}

function ProjectNotFound() {
  return (
    <EmptyState
      icon={<FolderX />}
      title="Project not found"
      description="It may have been deleted, or it belongs to another account."
      action={
        <GradientButton asChild>
          <Link to="/projects">Go to your projects</Link>
        </GradientButton>
      }
    />
  );
}

/** Only what was edited, so a save does not overwrite changes made in another tab. */
function getChanges(project: Project, values: ProjectFormValues): ProjectUpdate {
  const changes: ProjectUpdate = {};
  if (values.name !== project.name) changes.name = values.name;
  if (values.slug !== project.slug) changes.slug = values.slug;
  if (values.description !== project.description) changes.description = values.description;
  if (values.logo_url !== project.logo_url) changes.logo_url = values.logo_url;
  if (values.is_public !== project.is_public) changes.is_public = values.is_public;
  return changes;
}

function ProjectSettings({ project }: { project: Project }) {
  const navigate = useNavigate();
  const updateProject = useUpdateProject(project.id);
  const deleteProject = useDeleteProject();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const handleSave = async (values: ProjectFormValues) => {
    const saved = await updateProject.mutateAsync(getChanges(project, values));
    toaster.success({ title: 'Changes saved' });
    return saved;
  };

  const handleDelete = () => {
    deleteProject.mutate(project.id, {
      onSuccess: () => {
        toaster.success({ title: `${project.name} was deleted` });
        void navigate('/projects', { replace: true });
      },
    });
  };

  const openDelete = () => {
    deleteProject.reset();
    setIsDeleteOpen(true);
  };

  return (
    <Stack gap="6">
      <Flex align="center" gap="4">
        <ProjectLogo name={project.name} logoUrl={project.logo_url} />
        <Box minW="0">
          <Heading as="h1" size="3xl">
            Project settings
          </Heading>
          <Text color="fg.muted" overflowWrap="anywhere">
            {project.name}
          </Text>
        </Box>
      </Flex>

      {project.is_public && <PublicPageLink slug={project.slug} />}

      <GlassCard interactive={false}>
        <ProjectForm project={project} submitLabel="Save changes" onSubmit={handleSave} />
      </GlassCard>

      <GlassCard interactive={false} borderColor="border.error">
        <Flex justify="space-between" align="center" wrap="wrap" gap="4">
          <Box flex="1" minW="60">
            <Heading as="h2" size="lg">
              Delete this project
            </Heading>
            <Text color="fg.muted" mt="1">
              Its forms, responses, feedback, and reviews are deleted too. This can't be undone.
            </Text>
          </Box>
          <Button colorPalette="red" variant="outline" onClick={openDelete}>
            <Trash2 aria-hidden />
            Delete project
          </Button>
        </Flex>
      </GlassCard>

      <DeleteProjectDialog
        projectName={project.name}
        open={isDeleteOpen}
        isDeleting={deleteProject.isPending}
        error={deleteProject.error}
        onConfirm={handleDelete}
        onClose={() => setIsDeleteOpen(false)}
      />
    </Stack>
  );
}
