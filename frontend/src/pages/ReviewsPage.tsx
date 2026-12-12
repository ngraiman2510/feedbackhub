import { Box, Button, chakra, Flex, Heading, Stack, Text } from '@chakra-ui/react';
import { FolderX, SearchX, Star } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { FailedSentimentNotice } from '@/components/feedback/FailedSentimentNotice';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { getReviewElementId, ReviewCard } from '@/components/reviews/ReviewCard';
import { ReviewFilters } from '@/components/reviews/ReviewFilters';
import { AnimatedList } from '@/components/ui/AnimatedList';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { GradientButton } from '@/components/ui/GradientButton';
import { LoadingState } from '@/components/ui/LoadingState';
import { Pagination } from '@/components/ui/Pagination';
import { useNumericParam } from '@/hooks/useNumericParam';
import { useProject } from '@/hooks/useProjects';
import { useDeleteReview, useReviewFilters, useReviewList } from '@/hooks/useReviews';
import { toaster } from '@/lib/toaster';
import { getErrorCode, getErrorMessage } from '@/services/api';

const PAGE_SIZE = 20;

const StyledLink = chakra(Link);

export default function ReviewsPage() {
  const projectId = useNumericParam('projectId');
  return (
    <PageWrapper title="Reviews" display="flex" flexDirection="column" gap="6">
      {projectId === null ? (
        <ProjectNotFound />
      ) : (
        // The key stops one project's results from showing in another.
        <ReviewList key={projectId} projectId={projectId} />
      )}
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

/** Says where approved reviews go, and whether that page is on for this project. */
function PublicPageNote({ projectId }: { projectId: number }) {
  const { data: project } = useProject(projectId);
  const linkStyle = {
    color: 'brand.fg',
    fontWeight: 'medium',
    textDecoration: 'underline',
    borderRadius: 'sm',
    focusVisibleRing: 'outside',
  } as const;

  return (
    <Text color="fg.muted" mt="1" maxW="65ch">
      Only approved reviews appear on your public page. Only you can see the rest.
      {project?.is_public && (
        <>
          {' '}
          <StyledLink to={`/p/${project.slug}`} target="_blank" rel="noopener" {...linkStyle}>
            View public page (opens in a new tab)
          </StyledLink>
        </>
      )}
      {project && !project.is_public && (
        <>
          {' '}
          This project is private, so its public page is off.{' '}
          <StyledLink to={`/projects/${projectId}/settings`} {...linkStyle}>
            Change this in settings
          </StyledLink>
        </>
      )}
    </Text>
  );
}

function ReviewList({ projectId }: { projectId: number }) {
  const { filters, hasFilters, page, setFilters, clearFilters, getPagePath, setPage } =
    useReviewFilters();
  const { data, error, isPending, isPlaceholderData, isFetching, refetch } = useReviewList(
    projectId,
    { ...filters, page, pageSize: PAGE_SIZE },
  );
  const deleteReview = useDeleteReview();
  // Kept after closing, so the id stays valid while the dialog fades out.
  const [reviewToDelete, setReviewToDelete] = useState<number | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const countRef = useRef<HTMLParagraphElement>(null);
  // The list refreshes after a change, which can remove the review that was just focused.
  const focusAfterUpdate = useRef<number | null>(null);
  useEffect(() => {
    const reviewId = focusAfterUpdate.current;
    if (reviewId === null || isPlaceholderData) return;
    focusAfterUpdate.current = null;
    requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return;
      const card = document.getElementById(getReviewElementId(reviewId));
      (card ?? countRef.current)?.focus({ preventScroll: true });
    });
  }, [data, isPlaceholderData]);

  if (getErrorCode(error) === 'NOT_FOUND') return <ProjectNotFound />;

  /** The button that had focus may be gone. Moves to its review or, if that left too, the count. */
  const restoreFocus = (reviewId: number) => {
    focusAfterUpdate.current = reviewId;
    requestAnimationFrame(() => {
      const card = document.getElementById(getReviewElementId(reviewId));
      (card ?? countRef.current)?.focus({ preventScroll: true });
    });
  };

  const handleDelete = () => {
    if (reviewToDelete === null) return;
    deleteReview.mutate(reviewToDelete, {
      onSuccess: () => {
        toaster.success({ title: 'Review deleted' });
        setIsDeleteOpen(false);
        restoreFocus(reviewToDelete);
      },
      onError: (deleteError) => {
        setIsDeleteOpen(false);
        toaster.error({
          title: 'The review was not deleted',
          description: getErrorMessage(deleteError),
        });
      },
    });
  };

  const isEmpty = data?.total === 0 && !hasFilters && !isPlaceholderData;

  const renderContent = () => {
    if (isPending) return <LoadingState label="Loading reviews" />;
    if (!data) {
      return (
        <ErrorState
          title="The reviews could not be loaded"
          error={error}
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      );
    }
    if (isEmpty) {
      return (
        <EmptyState
          icon={<Star />}
          title="No reviews yet"
          description="Create a review form and share its link. New reviews wait here until you approve them."
          action={
            <GradientButton asChild>
              <Link to={`/projects/${projectId}/forms/new`}>Create a form</Link>
            </GradientButton>
          }
        />
      );
    }
    if (data.total === 0) {
      return (
        <EmptyState
          icon={<SearchX />}
          title="No reviews match"
          description="Try removing some filters."
          action={
            <Button variant="outline" onClick={clearFilters}>
              Clear filters
            </Button>
          }
        />
      );
    }
    // The last review on the final page is gone, or the address has a page that never existed.
    if (data.items.length === 0 && !isPlaceholderData) {
      return <Navigate to={getPagePath(Math.ceil(data.total / PAGE_SIZE))} replace />;
    }
    return (
      <Stack gap="6">
        <FailedSentimentNotice projectId={projectId} items={data.items} />
        <AnimatedList
          aria-label="Reviews"
          aria-busy={isPlaceholderData}
          display="grid"
          gridTemplateColumns={{ base: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' }}
          gap="5"
          opacity={isPlaceholderData ? 0.6 : 1}
        >
          {data.items.map((review) => (
            <ReviewCard
              key={review.id}
              review={review}
              onModerated={restoreFocus}
              onDelete={(target) => {
                setReviewToDelete(target.id);
                setIsDeleteOpen(true);
              }}
            />
          ))}
        </AnimatedList>
        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={data.total}
          onPageChange={(next) => {
            setPage(next);
            window.scrollTo({ top: 0 });
            countRef.current?.focus({ preventScroll: true });
          }}
        />
      </Stack>
    );
  };

  return (
    <>
      <Box>
        <Heading as="h1" size="3xl">
          Reviews
        </Heading>
        <PublicPageNote projectId={projectId} />
      </Box>

      {!isEmpty && (
        <Stack gap="4">
          <ReviewFilters filters={filters} onChange={setFilters} />
          <Flex align="center" gap="3" minH="8">
            <Text ref={countRef} tabIndex={-1} outline="none" role="status" color="fg.muted">
              {data && !isPlaceholderData && (data.total === 1 ? '1 review' : `${data.total} reviews`)}
            </Text>
            {hasFilters && (
              <Button size="sm" variant="ghost" onClick={clearFilters}>
                Clear filters
              </Button>
            )}
          </Flex>
        </Stack>
      )}

      {renderContent()}
      <ConfirmDialog
        open={isDeleteOpen}
        title="Delete this review?"
        description="It will be gone for good. To only keep it off your public page, reject it instead."
        confirmLabel="Delete review"
        isLoading={deleteReview.isPending}
        onConfirm={handleDelete}
        onClose={() => setIsDeleteOpen(false)}
      />
    </>
  );
}
