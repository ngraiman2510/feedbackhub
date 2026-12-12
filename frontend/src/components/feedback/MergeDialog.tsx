import { Button, CloseButton, Dialog, Flex, Portal, RadioCard, Stack, Text } from '@chakra-ui/react';
import { useState } from 'react';
import { ErrorState } from '@/components/ui/ErrorState';
import { GradientButton } from '@/components/ui/GradientButton';
import { LoadingState } from '@/components/ui/LoadingState';
import { useFeedbackList, useMergeFeedback } from '@/hooks/useFeedback';
import { getErrorMessage } from '@/services/api';
import type { Feedback, FeedbackDetail } from '@/types/feedback';
import { formatDate, getLabel, STATUS_OPTIONS } from './labels';
import { SearchInput } from './SearchInput';

const RESULT_COUNT = 10;

interface MergeDialogProps {
  feedback: FeedbackDetail;
  open: boolean;
  onClose: () => void;
  onMerged: (target: FeedbackDetail) => void;
}

export function MergeDialog({ feedback, open, onClose, onMerged }: MergeDialogProps) {
  const merge = useMergeFeedback(feedback.id);

  const close = () => {
    merge.reset();
    onClose();
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(details) => {
        if (!details.open && !merge.isPending) close();
      }}
      lazyMount
      unmountOnExit
      size="lg"
      scrollBehavior="inside"
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner px="4">
          <Dialog.Content>
            <Dialog.Header>
              <Dialog.Title fontFamily="heading">Merge into another item</Dialog.Title>
            </Dialog.Header>
            <MergeForm feedback={feedback} merge={merge} onClose={close} onMerged={onMerged} />
            <Dialog.CloseTrigger asChild>
              <CloseButton size="sm" aria-label="Close" disabled={merge.isPending} />
            </Dialog.CloseTrigger>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}

interface MergeFormProps {
  feedback: FeedbackDetail;
  merge: ReturnType<typeof useMergeFeedback>;
  onClose: () => void;
  onMerged: (target: FeedbackDetail) => void;
}

function MergeForm({ feedback, merge, onClose, onMerged }: MergeFormProps) {
  const [search, setSearch] = useState('');
  const [target, setTarget] = useState<Feedback | null>(null);

  return (
    <>
      <Dialog.Body>
        <Stack gap="5">
          <Dialog.Description color="fg.muted">
            Use this when two items say the same thing. “{feedback.title}” will leave the inbox and
            be listed on the item you choose
            {feedback.merged_count > 0 && ', along with everything already merged into it'}. The
            item you choose keeps its own title, status, and tags. This can't be undone.
          </Dialog.Description>
          <SearchInput
            label="Find the item to keep"
            placeholder="Title or description"
            value={search}
            onChange={(next) => {
              setSearch(next);
              // The chosen item may not be in the new results.
              setTarget(null);
            }}
          />
          <MergeTargets
            feedback={feedback}
            search={search}
            target={target}
            isDisabled={merge.isPending}
            onSelect={setTarget}
          />
        </Stack>
      </Dialog.Body>
      <Dialog.Footer flexWrap="wrap">
        {Boolean(merge.error) && (
          <Text role="alert" color="fg.error" w="full">
            {getErrorMessage(merge.error)}
          </Text>
        )}
        <Button variant="outline" size="lg" onClick={onClose} disabled={merge.isPending}>
          Cancel
        </Button>
        <GradientButton
          type="button"
          disabled={!target}
          loading={merge.isPending}
          loadingText="Merging"
          onClick={() => {
            if (target) merge.mutate(target.id, { onSuccess: onMerged });
          }}
        >
          Merge
        </GradientButton>
      </Dialog.Footer>
    </>
  );
}

interface MergeTargetsProps {
  feedback: FeedbackDetail;
  search: string;
  target: Feedback | null;
  isDisabled: boolean;
  onSelect: (target: Feedback) => void;
}

function MergeTargets({ feedback, search, target, isDisabled, onSelect }: MergeTargetsProps) {
  // The inbox list already leaves out merged items, which can't be merged into.
  const { data, error, isPending, isFetching, isPlaceholderData, refetch } = useFeedbackList(
    feedback.project_id,
    {
      search,
      status: null,
      category: null,
      tag: '',
      sentiment: null,
      page: 1,
      // One extra, because this item may be among the results.
      pageSize: RESULT_COUNT + 1,
    },
  );

  if (isPending) return <LoadingState label="Looking for items" />;
  if (!data) {
    return (
      <ErrorState
        title="The items could not be loaded"
        error={error}
        onRetry={() => void refetch()}
        isRetrying={isFetching}
      />
    );
  }

  const others = data.items.filter((item) => item.id !== feedback.id);
  const choices = others.slice(0, RESULT_COUNT);
  const hasMore = others.length > choices.length || data.total > data.items.length;
  if (choices.length === 0) {
    return (
      <Text role="status" color="fg.muted" py="6" textAlign="center">
        {search
          ? `Nothing else matches “${search}”. Try other words.`
          : 'There is no other feedback in this project to merge into.'}
      </Text>
    );
  }

  return (
    <Stack gap="3" opacity={isPlaceholderData ? 0.6 : 1}>
      <RadioCard.Root
        value={target ? String(target.id) : null}
        // Old results stay visible while new ones load, and must not be picked.
        disabled={isDisabled || isPlaceholderData}
        onValueChange={({ value }) => {
          const choice = choices.find((item) => String(item.id) === value);
          if (choice) onSelect(choice);
        }}
        size="sm"
      >
        <RadioCard.Label>Merge into</RadioCard.Label>
        <Stack gap="2">
          {choices.map((item) => (
            <RadioCard.Item key={item.id} value={String(item.id)} flex="none">
              <RadioCard.ItemHiddenInput />
              <RadioCard.ItemControl>
                <RadioCard.ItemContent minW="0">
                  <RadioCard.ItemText overflowWrap="anywhere">{item.title}</RadioCard.ItemText>
                  <RadioCard.ItemDescription>
                    {getLabel(STATUS_OPTIONS, item.status)}, added {formatDate(item.created_at)}
                  </RadioCard.ItemDescription>
                </RadioCard.ItemContent>
                <RadioCard.ItemIndicator />
              </RadioCard.ItemControl>
            </RadioCard.Item>
          ))}
        </Stack>
      </RadioCard.Root>
      {hasMore && (
        <Flex as="p" textStyle="sm" color="fg.muted">
          Showing the newest {choices.length}. Search to find others.
        </Flex>
      )}
    </Stack>
  );
}
