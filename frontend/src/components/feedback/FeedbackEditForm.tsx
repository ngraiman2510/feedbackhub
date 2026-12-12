import { Button, Flex, Stack, Text, Textarea } from '@chakra-ui/react';
import { useState, type SubmitEvent } from 'react';
import { AnimatedInput } from '@/components/ui/AnimatedInput';
import { FormField } from '@/components/ui/FormField';
import { GradientButton } from '@/components/ui/GradientButton';
import { useUpdateFeedback } from '@/hooks/useFeedback';
import { toaster } from '@/lib/toaster';
import { getErrorMessage, getFieldErrors } from '@/services/api';
import type { FeedbackDetail, FeedbackUpdate } from '@/types/feedback';
import { LIMITS } from './labels';

interface FeedbackEditFormProps {
  feedback: FeedbackDetail;
  onClose: () => void;
}

/** Keeps its own copy of the text, so background refreshes don't touch what is being typed. */
export function FeedbackEditForm({ feedback, onClose }: FeedbackEditFormProps) {
  const { mutate, isPending, error } = useUpdateFeedback(feedback.id);
  const [original] = useState({ title: feedback.title, description: feedback.description });
  const [title, setTitle] = useState(original.title);
  const [description, setDescription] = useState(original.description);
  const [titleError, setTitleError] = useState<string>();
  const fieldErrors = getFieldErrors(error);
  const hasFieldErrors = Object.keys(fieldErrors).length > 0;

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;
    if (!title.trim()) {
      setTitleError('Enter a title.');
      event.currentTarget.querySelector<HTMLInputElement>('input[name="title"]')?.focus();
      return;
    }
    // Only what was edited, so a save does not overwrite changes made in another tab.
    const changes: FeedbackUpdate = {};
    if (title.trim() !== original.title) changes.title = title.trim();
    if (description.trim() !== original.description) changes.description = description.trim();
    if (Object.keys(changes).length === 0) {
      onClose();
      return;
    }
    mutate(changes, {
      onSuccess: () => {
        toaster.success({ title: 'Changes saved' });
        onClose();
      },
    });
  };

  return (
    <form noValidate onSubmit={handleSubmit}>
      <Stack gap="5">
        <AnimatedInput
          label="Title"
          name="title"
          required
          autoFocus
          maxLength={LIMITS.title}
          value={title}
          error={titleError ?? fieldErrors.title}
          onChange={(event) => {
            setTitle(event.target.value);
            setTitleError(undefined);
          }}
        />
        <FormField label="Description" error={fieldErrors.description}>
          <Textarea
            rows={8}
            maxLength={LIMITS.description}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </FormField>
        {Boolean(error) && (
          <Text role="alert" color="fg.error">
            {hasFieldErrors ? 'Check the marked fields and try again.' : getErrorMessage(error)}
          </Text>
        )}
        <Flex wrap="wrap" gap="3">
          <GradientButton loading={isPending} loadingText="Saving">
            Save changes
          </GradientButton>
          <Button type="button" variant="outline" size="lg" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
        </Flex>
      </Stack>
    </form>
  );
}
