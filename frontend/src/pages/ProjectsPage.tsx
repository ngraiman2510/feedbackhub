import { Box, Flex, Heading, Stack, Text } from '@chakra-ui/react';
import { FolderPlus, Plus } from 'lucide-react';
import { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { CreateProjectDialog } from '@/components/projects/CreateProjectDialog';
import { ProjectCard } from '@/components/projects/ProjectCard';
import { AnimatedList } from '@/components/ui/AnimatedList';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { LoadingState } from '@/components/ui/LoadingState';
import { Pagination } from '@/components/ui/Pagination';
import { useProjects } from '@/hooks/useProjects';

const PAGE_SIZE = 12;

function toPageNumber(value: string | null): number {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

export default function ProjectsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [isCreating, setIsCreating] = useState(false);
  const page = toPageNumber(searchParams.get('page'));
  const { data, error, isPending, isPlaceholderData, isFetching, refetch } = useProjects(
    page,
    PAGE_SIZE,
  );

  const openDialog = () => setIsCreating(true);

  const renderContent = () => {
    if (isPending) return <LoadingState label="Loading your projects" />;
    if (!data) {
      return (
        <ErrorState
          title="Your projects could not be loaded"
          error={error}
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      );
    }
    if (data.total === 0) return <FirstProject onCreate={openDialog} />;
    // The last project on the final page was deleted, or the address has a page that never existed.
    if (data.items.length === 0 && !isPlaceholderData) {
      return <Navigate to={`?page=${Math.ceil(data.total / PAGE_SIZE)}`} replace />;
    }
    return (
      <Stack gap="8">
        <AnimatedList
          display="grid"
          gridTemplateColumns={{ base: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' }}
          gap="5"
          aria-busy={isPlaceholderData}
        >
          {data.items.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </AnimatedList>
        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={data.total}
          onPageChange={(next) => {
            setSearchParams({ page: String(next) });
            window.scrollTo({ top: 0 });
          }}
        />
      </Stack>
    );
  };

  return (
    <PageWrapper title="Projects" display="flex" flexDirection="column" gap="8">
      <Flex justify="space-between" align="center" wrap="wrap" gap="4">
        <Box>
          <Heading as="h1" size="3xl">
            Projects
          </Heading>
          <Text color="fg.muted" mt="1">
            One for each product or service you want to hear about.
          </Text>
        </Box>
        {Boolean(data?.total) && (
          <GradientButton type="button" onClick={openDialog}>
            <Plus aria-hidden />
            New project
          </GradientButton>
        )}
      </Flex>
      {renderContent()}
      <CreateProjectDialog open={isCreating} onClose={() => setIsCreating(false)} />
    </PageWrapper>
  );
}

const STEPS = [
  { title: 'Name your project', text: 'Add a logo and description if you like.' },
  { title: 'Build a form', text: 'Ask for feedback, reviews, or survey answers.' },
  { title: 'Share the link', text: 'Customers reply without creating an account.' },
];

function FirstProject({ onCreate }: { onCreate: () => void }) {
  return (
    <GlassCard interactive={false} p={{ base: '4', md: '8' }}>
      <EmptyState
        icon={<FolderPlus />}
        title="Start hearing from your customers"
        description="Create a project for your product or service. Its forms, feedback, and reviews all live there."
        action={
          <GradientButton type="button" onClick={onCreate}>
            <Plus aria-hidden />
            Create your first project
          </GradientButton>
        }
      />
      <Flex
        as="ol"
        listStyleType="none"
        direction={{ base: 'column', md: 'row' }}
        gap="6"
        borderTopWidth="1px"
        pt="8"
        px={{ base: '2', md: '4' }}
      >
        {STEPS.map(({ title, text }, index) => (
          <Flex as="li" key={title} gap="3" flex="1">
            <Text
              as="span"
              alignSelf="flex-start"
              bg="marker.solid"
              color="marker.contrast"
              fontFamily="heading"
              fontWeight="bold"
              px="2"
              borderRadius="xs"
            >
              {index + 1}
            </Text>
            <Box>
              <Text fontWeight="semibold">{title}</Text>
              <Text color="fg.muted" textStyle="sm">
                {text}
              </Text>
            </Box>
          </Flex>
        ))}
      </Flex>
    </GlassCard>
  );
}
