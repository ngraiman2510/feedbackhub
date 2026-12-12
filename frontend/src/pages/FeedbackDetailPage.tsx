import { Box, Button, chakra, Flex, Grid, Heading, Stack, Text } from '@chakra-ui/react';
import { ArrowLeft, GitMerge, MessageSquareX, Pencil, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FeedbackEditForm } from '@/components/feedback/FeedbackEditForm';
import { FeedbackSidebar } from '@/components/feedback/FeedbackSidebar';
import { MergeDialog } from '@/components/feedback/MergeDialog';
import { MergedItems, MergedNotice } from '@/components/feedback/MergedItems';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { LoadingState } from '@/components/ui/LoadingState';
import { useCurrentProject } from '@/hooks/useCurrentProject';
import { useDeleteFeedback, useFeedbackItem } from '@/hooks/useFeedback';
import { useNumericParam } from '@/hooks/useNumericParam';
import { toaster } from '@/lib/toaster';
import { getErrorCode, getErrorMessage } from '@/services/api';
import type { FeedbackDetail } from '@/types/feedback';

const StyledLink = chakra(Link);

export default function FeedbackDetailPage() {
  const feedbackId = useNumericParam('feedbackId');
  const { data: feedback, error, isPending, isFetching, refetch } = useFeedbackItem(feedbackId);
  useCurrentProject(feedback?.project_id);

  const renderContent = () => {
    if (feedbackId === null || getErrorCode(error) === 'NOT_FOUND') return <FeedbackNotFound />;
    if (isPending) return <LoadingState label="Loading feedback" />;
    if (!feedback) {
      return (
        <ErrorState
          title="The feedback could not be loaded"
          error={error}
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      );
    }
    // The key closes dialogs and forms when moving between items.
    return <FeedbackContent key={feedback.id} feedback={feedback} />;
  };

  return (
    <PageWrapper title={feedback?.title ?? 'Feedback'} display="flex" flexDirection="column">
      {renderContent()}
    </PageWrapper>
  );
}

function FeedbackNotFound() {
  return (
    <EmptyState
      icon={<MessageSquareX />}
      title="Feedback not found"
      description="It may have been deleted, or it belongs to another account."
      action={
        <GradientButton asChild>
          <Link to="/projects">Go to your projects</Link>
        </GradientButton>
      }
    />
  );
}

/** The filters of the inbox this page was opened from, so going back keeps them. */
function getInboxSearch(state: unknown): string {
  return typeof state === 'object' &&
    state !== null &&
    'inboxSearch' in state &&
    typeof state.inboxSearch === 'string'
    ? state.inboxSearch
    : '';
}

function FeedbackContent({ feedback }: { feedback: FeedbackDetail }) {
  const navigate = useNavigate();
  const location = useLocation();
  const linkState = { inboxSearch: getInboxSearch(location.state) };
  const inboxPath = `/projects/${feedback.project_id}/feedback${linkState.inboxSearch}`;

  const deleteFeedback = useDeleteFeedback();
  const [isEditing, setIsEditing] = useState(false);
  const [openDialog, setOpenDialog] = useState<'merge' | 'delete' | null>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const isMerged = feedback.merged_into_id !== null;

  const closeEditor = () => {
    setIsEditing(false);
    // The form that had focus is gone, so return to the button that opened it.
    requestAnimationFrame(() => editButtonRef.current?.focus());
  };

  const handleMerged = (target: FeedbackDetail) => {
    toaster.success({ title: 'Items merged', description: 'You are now on the item you kept.' });
    void navigate(`/feedback/${target.id}`, { state: linkState });
  };

  const handleDelete = () => {
    deleteFeedback.mutate(feedback.id, {
      onSuccess: () => {
        toaster.success({ title: 'Feedback deleted' });
        void navigate(inboxPath, { replace: true });
      },
      onError: (error) => {
        setOpenDialog(null);
        toaster.error({
          title: 'The feedback was not deleted',
          description: getErrorMessage(error),
        });
      },
    });
  };

  return (
    <Stack gap="6">
      <StyledLink
        to={inboxPath}
        alignSelf="flex-start"
        display="inline-flex"
        alignItems="center"
        gap="2"
        color="fg.muted"
        textStyle="sm"
        fontWeight="medium"
        borderRadius="sm"
        focusVisibleRing="outside"
        _hover={{ color: 'fg' }}
      >
        <ArrowLeft size={16} aria-hidden />
        Back to feedback
      </StyledLink>

      {feedback.merged_into_id !== null && (
        <MergedNotice targetId={feedback.merged_into_id} linkState={linkState} />
      )}

      <Grid
        templateColumns={{ base: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) 20rem' }}
        gap="6"
        alignItems="start"
      >
        <Stack gap="6" minW="0">
          <GlassCard interactive={false} p={{ base: '5', md: '8' }}>
            {isEditing && !isMerged ? (
              <>
                <Heading as="h1" size="2xl" mb="5">
                  Edit feedback
                </Heading>
                <FeedbackEditForm feedback={feedback} onClose={closeEditor} />
              </>
            ) : (
              <Stack gap="6">
                <Heading as="h1" size={{ base: '2xl', md: '3xl' }} overflowWrap="anywhere">
                  {feedback.title}
                </Heading>
                {feedback.description ? (
                  <Text whiteSpace="pre-wrap" overflowWrap="anywhere" maxW="70ch">
                    {feedback.description}
                  </Text>
                ) : (
                  <Text color="fg.muted">No description.</Text>
                )}
                <Flex wrap="wrap" gap="3" borderTopWidth="1px" pt="5">
                  {!isMerged && (
                    <>
                      <Button
                        ref={editButtonRef}
                        variant="outline"
                        onClick={() => setIsEditing(true)}
                      >
                        <Pencil aria-hidden />
                        Edit
                      </Button>
                      <Button variant="outline" onClick={() => setOpenDialog('merge')}>
                        <GitMerge aria-hidden />
                        Merge
                      </Button>
                    </>
                  )}
                  <Button
                    variant="ghost"
                    colorPalette="red"
                    onClick={() => setOpenDialog('delete')}
                  >
                    <Trash2 aria-hidden />
                    Delete
                  </Button>
                </Flex>
              </Stack>
            )}
          </GlassCard>
          <MergedItems items={feedback.merged_items} linkState={linkState} />
        </Stack>

        <Box minW="0">
          <FeedbackSidebar feedback={feedback} isReadOnly={isMerged} />
        </Box>
      </Grid>

      <MergeDialog
        feedback={feedback}
        open={openDialog === 'merge'}
        onClose={() => setOpenDialog(null)}
        onMerged={handleMerged}
      />
      <ConfirmDialog
        open={openDialog === 'delete'}
        title="Delete this feedback?"
        description={
          feedback.merged_count > 0
            ? "It will be gone for good. Items merged into it won't be deleted, and will return to the inbox."
            : 'It will be gone for good.'
        }
        confirmLabel="Delete feedback"
        isLoading={deleteFeedback.isPending}
        onConfirm={handleDelete}
        onClose={() => setOpenDialog(null)}
      />
    </Stack>
  );
}
