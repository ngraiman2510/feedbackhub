import { Button, CloseButton, Dialog, Flex, Portal, SimpleGrid, Stack, Text, Textarea } from '@chakra-ui/react';
import { useState, type SubmitEvent } from 'react';
import { AnimatedInput } from '@/components/ui/AnimatedInput';
import { FormField } from '@/components/ui/FormField';
import { GradientButton } from '@/components/ui/GradientButton';
import { useCreateFeedback } from '@/hooks/useFeedback';
import { toaster } from '@/lib/toaster';
import { getErrorMessage, getFieldErrors } from '@/services/api';
import type { FeedbackCategory, FeedbackStatus } from '@/types';
import { ChoiceSelect } from './ChoiceSelect';
import { CATEGORY_OPTIONS, LIMITS, STATUS_OPTIONS } from './labels';
import { TagEditor } from './TagEditor';

interface AddFeedbackDialogProps {
  projectId: number;
  open: boolean;
  onClose: () => void;
}

export function AddFeedbackDialog({ projectId, open, onClose }: AddFeedbackDialogProps) {
  const createFeedback = useCreateFeedback(projectId);

  const close = () => {
    createFeedback.reset();
    onClose();
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(details) => {
        if (!details.open && !createFeedback.isPending) close();
      }}
      // A stray click outside should not throw away what was typed.
      closeOnInteractOutside={false}
      // Clears the form each time the dialog closes.
      lazyMount
      unmountOnExit
      size="lg"
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner px="4">
          <Dialog.Content>
            <Dialog.Header>
              <Dialog.Title fontFamily="heading">Add feedback</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body pb="6">
              <AddFeedbackForm createFeedback={createFeedback} onClose={close} />
            </Dialog.Body>
            <Dialog.CloseTrigger asChild>
              <CloseButton size="sm" aria-label="Close" disabled={createFeedback.isPending} />
            </Dialog.CloseTrigger>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}

interface AddFeedbackFormProps {
  createFeedback: ReturnType<typeof useCreateFeedback>;
  onClose: () => void;
}

function AddFeedbackForm({ createFeedback, onClose }: AddFeedbackFormProps) {
  const { mutate, isPending, error } = createFeedback;
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<FeedbackCategory>('feature');
  const [status, setStatus] = useState<FeedbackStatus>('new');
  const [tags, setTags] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [titleError, setTitleError] = useState<string>();

  const fieldErrors = getFieldErrors(error);
  const tagsError = Object.entries(fieldErrors).find(([field]) => field.startsWith('tags'))?.[1];
  const hasFieldErrors = Object.keys(fieldErrors).length > 0;

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;
    if (!title.trim()) {
      setTitleError('Enter a title.');
      event.currentTarget.querySelector<HTMLInputElement>('input[name="title"]')?.focus();
      return;
    }
    mutate(
      {
        title: title.trim(),
        category,
        status,
        tags,
        description: description.trim() || undefined,
        submitter_name: name.trim() || undefined,
        submitter_email: email.trim() || undefined,
      },
      {
        onSuccess: () => {
          toaster.success({ title: 'Feedback added' });
          onClose();
        },
      },
    );
  };

  return (
    <form noValidate onSubmit={handleSubmit}>
      <Stack gap="5">
        <Text color="fg.muted">
          For feedback you heard by email, on a call, or anywhere else outside your forms.
        </Text>
        <AnimatedInput
          label="Title"
          name="title"
          required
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
            rows={5}
            maxLength={LIMITS.description}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </FormField>
        <SimpleGrid columns={2} gap="4">
          <ChoiceSelect
            label="Category"
            options={CATEGORY_OPTIONS}
            value={category}
            error={fieldErrors.category}
            onChange={setCategory}
          />
          <ChoiceSelect
            label="Status"
            options={STATUS_OPTIONS}
            value={status}
            error={fieldErrors.status}
            onChange={setStatus}
          />
        </SimpleGrid>
        <TagEditor tags={tags} onChange={setTags} error={tagsError} />
        <SimpleGrid columns={{ base: 1, sm: 2 }} gap="4">
          <AnimatedInput
            label="Customer name"
            hint="Optional"
            autoComplete="off"
            maxLength={LIMITS.name}
            value={name}
            error={fieldErrors.submitter_name}
            onChange={(event) => setName(event.target.value)}
          />
          <AnimatedInput
            label="Customer email"
            hint="Optional"
            type="email"
            autoComplete="off"
            maxLength={LIMITS.email}
            value={email}
            error={fieldErrors.submitter_email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </SimpleGrid>
        {Boolean(error) && (
          <Text role="alert" color="fg.error">
            {hasFieldErrors ? 'Check the marked fields and try again.' : getErrorMessage(error)}
          </Text>
        )}
        <Flex justify="flex-end" wrap="wrap" gap="3">
          <Button type="button" variant="outline" size="lg" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <GradientButton loading={isPending} loadingText="Adding feedback">
            Add feedback
          </GradientButton>
        </Flex>
      </Stack>
    </form>
  );
}
