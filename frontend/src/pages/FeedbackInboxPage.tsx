import { Box, Button, Flex, Heading, Stack, Text } from '@chakra-ui/react';
import { FolderX, Plus, SearchX } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { AddFeedbackDialog } from '@/components/feedback/AddFeedbackDialog';
import { FailedSentimentNotice } from '@/components/feedback/FailedSentimentNotice';
import { FeedbackCard } from '@/components/feedback/FeedbackCard';
import { FeedbackFilters } from '@/components/feedback/FeedbackFilters';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { AnimatedList } from '@/components/ui/AnimatedList';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { GradientButton } from '@/components/ui/GradientButton';
import { LoadingState } from '@/components/ui/LoadingState';
import { Pagination } from '@/components/ui/Pagination';
import { useFeedbackFilters, useFeedbackList } from '@/hooks/useFeedback';
import { useNumericParam } from '@/hooks/useNumericParam';
import { getErrorCode } from '@/services/api';

const PAGE_SIZE = 20;

export default function FeedbackInboxPage() {
  const projectId = useNumericParam('projectId');
  return (
    <PageWrapper title="Feedback" display="flex" flexDirection="column" gap="6">
      {projectId === null ? (
        <ProjectNotFound />
      ) : (
        // The key stops one project's search text and results from showing in another.
        <FeedbackInbox key={projectId} projectId={projectId} />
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

function FeedbackInbox({ projectId }: { projectId: number }) {
  const { filters, hasFilters, page, setFilters, clearFilters, getPagePath, setPage } =
    useFeedbackFilters();
  const { data, error, isPending, isPlaceholderData, isFetching, refetch } = useFeedbackList(
    projectId,
    { ...filters, page, pageSize: PAGE_SIZE },
  );
  const [isAdding, setIsAdding] = useState(false);
  const countRef = useRef<HTMLParagraphElement>(null);

  if (getErrorCode(error) === 'NOT_FOUND') return <ProjectNotFound />;

  const isInboxEmpty = data?.total === 0 && !hasFilters && !isPlaceholderData;
  const tagSuggestions = [...new Set(data?.items.flatMap((item) => item.tags))].sort((a, b) =>
    a.localeCompare(b),
  );
  const openDialog = () => setIsAdding(true);

  const renderContent = () => {
    if (isPending) return <LoadingState label="Loading feedback" />;
    if (!data) {
      return (
        <ErrorState
          title="The feedback could not be loaded"
          error={error}
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      );
    }
    if (isInboxEmpty) return <NothingYet projectId={projectId} onAdd={openDialog} />;
    if (data.total === 0) {
      return (
        <EmptyState
          icon={<SearchX />}
          title="No feedback matches"
          description="Try other words, or remove some filters."
          action={
            <Button variant="outline" onClick={clearFilters}>
              Clear filters
            </Button>
          }
        />
      );
    }
    // The last item on the final page is gone, or the address has a page that never existed.
    if (data.items.length === 0 && !isPlaceholderData) {
      return <Navigate to={getPagePath(Math.ceil(data.total / PAGE_SIZE))} replace />;
    }
    return (
      <Stack gap="6">
        <FailedSentimentNotice projectId={projectId} items={data.items} />
        <AnimatedList
          aria-label="Feedback"
          aria-busy={isPlaceholderData}
          gap="3"
          opacity={isPlaceholderData ? 0.6 : 1}
        >
          {data.items.map((item) => (
            <FeedbackCard
              key={item.id}
              feedback={item}
              activeTag={filters.tag}
              onTagClick={(tag) => setFilters({ tag })}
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
      <Flex justify="space-between" align="center" wrap="wrap" gap="4">
        <Box>
          <Heading as="h1" size="3xl">
            Feedback
          </Heading>
          <Text color="fg.muted" mt="1">
            Ideas, bugs, and improvements from your customers, newest first.
          </Text>
        </Box>
        {!isInboxEmpty && (
          <GradientButton type="button" onClick={openDialog}>
            <Plus aria-hidden />
            Add feedback
          </GradientButton>
        )}
      </Flex>

      {!isInboxEmpty && (
        <Stack gap="4">
          <FeedbackFilters
            filters={filters}
            tagSuggestions={tagSuggestions}
            onChange={setFilters}
          />
          <Flex align="center" gap="3" minH="8">
            <Text ref={countRef} tabIndex={-1} outline="none" role="status" color="fg.muted">
              {data && !isPlaceholderData && formatCount(data.total, hasFilters)}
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
      <AddFeedbackDialog
        projectId={projectId}
        open={isAdding}
        onClose={() => setIsAdding(false)}
      />
    </>
  );
}

function formatCount(total: number, hasFilters: boolean): string {
  if (hasFilters) return total === 1 ? '1 match' : `${total} matches`;
  return total === 1 ? '1 item' : `${total} items`;
}

function NothingYet({ projectId, onAdd }: { projectId: number; onAdd: () => void }) {
  return (
    <EmptyState
      title="No feedback yet"
      description="Create a feedback form and share its link. What customers send shows up here."
      action={
        <Flex wrap="wrap" justify="center" gap="3">
          <GradientButton asChild>
            <Link to={`/projects/${projectId}/forms/new`}>Create a form</Link>
          </GradientButton>
          <Button variant="outline" size="lg" borderRadius="full" onClick={onAdd}>
            Add feedback by hand
          </Button>
        </Flex>
      }
    />
  );
}
