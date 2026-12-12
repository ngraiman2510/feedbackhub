import { Center, Flex, Heading, Stack, Text } from '@chakra-ui/react';
import { SearchX } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { Logo } from '@/components/layout/Logo';
import { MeshBackground } from '@/components/layout/MeshBackground';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { FormLinkCard } from '@/components/projects/FormLinkCard';
import { ProjectLogo } from '@/components/projects/ProjectLogo';
import { PublicReviewCard } from '@/components/projects/PublicReviewCard';
import { AnimatedList } from '@/components/ui/AnimatedList';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import { usePublicProject } from '@/hooks/useProjects';
import { getErrorCode } from '@/services/api';
import type { PublicProject } from '@/types/project';

export default function PublicProjectPage() {
  const { slug = '' } = useParams();
  const { data: project, error, isPending, isFetching, refetch } = usePublicProject(slug);

  // Private and missing projects look the same, so this does not reveal which ones exist.
  if (getErrorCode(error) === 'NOT_FOUND') {
    return (
      <PageWrapper title="Page not available" display="flex">
        <MeshBackground />
        <Center flex="1" p="6">
          <EmptyState
            icon={<SearchX />}
            title="This page isn't available"
            description="The link may have changed, or the page may be private. Please check the link with whoever sent it to you."
          />
        </Center>
      </PageWrapper>
    );
  }

  return (
    <PageWrapper title={project?.name} display="flex" flexDirection="column">
      <MeshBackground />
      {isPending && <LoadingState />}
      {!isPending && !project && (
        <ErrorState
          title="This page could not be loaded"
          error={error}
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      )}
      {project && <ProjectContent project={project} />}
    </PageWrapper>
  );
}

function ProjectContent({ project }: { project: PublicProject }) {
  const { name, description, logo_url, forms, reviews } = project;
  return (
    <Flex
      direction="column"
      flex="1"
      gap={{ base: '10', md: '14' }}
      w="full"
      maxW="4xl"
      mx="auto"
      px={{ base: '4', md: '8' }}
      py={{ base: '10', md: '16' }}
    >
      <Stack as="header" gap="5" align="flex-start">
        <ProjectLogo name={name} logoUrl={logo_url} size="lg" />
        <Heading as="h1" size={{ base: '4xl', md: '5xl' }} letterSpacing="tight" overflowWrap="anywhere">
          {name}
        </Heading>
        {description && (
          <Text
            textStyle={{ base: 'md', md: 'lg' }}
            color="fg.muted"
            maxW="65ch"
            whiteSpace="pre-line"
            overflowWrap="anywhere"
          >
            {description}
          </Text>
        )}
      </Stack>

      <Stack as="section" aria-labelledby="forms-heading" gap="5">
        <Heading as="h2" id="forms-heading" size="2xl">
          Tell us what you think
        </Heading>
        {forms.length > 0 ? (
          <AnimatedList>
            {forms.map((form) => (
              <FormLinkCard key={form.slug} form={form} />
            ))}
          </AnimatedList>
        ) : (
          <Text color="fg.muted">There are no open forms right now. Please check back later.</Text>
        )}
      </Stack>

      <Stack as="section" aria-labelledby="reviews-heading" gap="5">
        <Heading as="h2" id="reviews-heading" size="2xl">
          What customers say
        </Heading>
        {reviews.length > 0 ? (
          <AnimatedList
            display="grid"
            gridTemplateColumns={{ base: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }}
          >
            {reviews.map((review) => (
              <PublicReviewCard key={review.id} review={review} />
            ))}
          </AnimatedList>
        ) : (
          <Text color="fg.muted">No reviews have been published yet.</Text>
        )}
      </Stack>

      <Flex as="footer" mt="auto" pt="6" borderTopWidth="1px" align="center" gap="2" wrap="wrap">
        <Text textStyle="sm" color="fg.muted">
          Feedback collected with
        </Text>
        <Logo />
      </Flex>
    </Flex>
  );
}
