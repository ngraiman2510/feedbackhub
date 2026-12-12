import { Alert, Button, Dialog, Portal, Stack, Text } from '@chakra-ui/react';
import { useState, type SubmitEvent } from 'react';
import { AnimatedInput } from '@/components/ui/AnimatedInput';
import { getErrorMessage } from '@/services/api';

interface DeleteProjectDialogProps {
  projectName: string;
  open: boolean;
  isDeleting: boolean;
  /** Anything thrown by the delete request. */
  error: unknown;
  onConfirm: () => void;
  onClose: () => void;
}

export function DeleteProjectDialog(props: DeleteProjectDialogProps) {
  const { open, isDeleting, onClose } = props;
  return (
    <Dialog.Root
      role="alertdialog"
      placement="center"
      open={open}
      onOpenChange={(details) => {
        if (!details.open && !isDeleting) onClose();
      }}
      // Clears the typed name each time the dialog closes.
      lazyMount
      unmountOnExit
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner px="4">
          <Dialog.Content>
            <DeleteProjectForm {...props} />
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}

/** The browser shows repeated spaces as one, so they can't be required when typing the name. */
const collapseSpaces = (text: string): string => text.trim().replace(/\s+/g, ' ');

function DeleteProjectForm({
  projectName,
  isDeleting,
  error,
  onConfirm,
  onClose,
}: DeleteProjectDialogProps) {
  const [typedName, setTypedName] = useState('');
  const isMatch = collapseSpaces(typedName) === collapseSpaces(projectName);

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isMatch && !isDeleting) onConfirm();
  };

  return (
    <form onSubmit={handleSubmit}>
      <Dialog.Header>
        <Dialog.Title fontFamily="heading" overflowWrap="anywhere">
          Delete {projectName}?
        </Dialog.Title>
      </Dialog.Header>
      <Dialog.Body>
        <Stack gap="5">
          <Dialog.Description>
            All of its data goes with it: forms, responses, feedback, and reviews. Links and QR codes
            you have shared will stop working. This can't be undone.
          </Dialog.Description>
          {Boolean(error) && (
            <Alert.Root status="error" role="alert">
              <Alert.Indicator />
              <Alert.Title>{getErrorMessage(error)}</Alert.Title>
            </Alert.Root>
          )}
          <Stack gap="2">
            <Text overflowWrap="anywhere">
              To confirm, type <strong>{projectName}</strong>
            </Text>
            <AnimatedInput
              label="Project name"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={typedName}
              onChange={(event) => setTypedName(event.target.value)}
              disabled={isDeleting}
            />
          </Stack>
        </Stack>
      </Dialog.Body>
      <Dialog.Footer>
        <Button type="button" variant="outline" onClick={onClose} disabled={isDeleting}>
          Cancel
        </Button>
        <Button
          type="submit"
          colorPalette="red"
          disabled={!isMatch}
          loading={isDeleting}
          loadingText="Deleting"
        >
          Delete project
        </Button>
      </Dialog.Footer>
    </form>
  );
}
