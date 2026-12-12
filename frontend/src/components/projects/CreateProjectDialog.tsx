import { CloseButton, Dialog, Portal } from '@chakra-ui/react';
import { useNavigate } from 'react-router-dom';
import { useCreateProject } from '@/hooks/useProjects';
import { toaster } from '@/lib/toaster';
import { ProjectForm, type ProjectFormValues } from './ProjectForm';

interface CreateProjectDialogProps {
  open: boolean;
  onClose: () => void;
}

export function CreateProjectDialog({ open, onClose }: CreateProjectDialogProps) {
  const navigate = useNavigate();
  const createProject = useCreateProject();

  const handleCreate = async ({ name, description, logo_url, is_public }: ProjectFormValues) => {
    const project = await createProject.mutateAsync({ name, description, logo_url, is_public });
    toaster.success({ title: 'Project created', description: 'Next, add your first form.' });
    void navigate(`/projects/${project.id}/forms`);
    return project;
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(details) => {
        if (!details.open && !createProject.isPending) onClose();
      }}
      // Clears the form each time the dialog closes.
      lazyMount
      unmountOnExit
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner px="4">
          <Dialog.Content>
            <Dialog.Header>
              <Dialog.Title fontFamily="heading">New project</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body pb="6">
              <ProjectForm submitLabel="Create project" onSubmit={handleCreate} onCancel={onClose} />
            </Dialog.Body>
            <Dialog.CloseTrigger asChild>
              <CloseButton size="sm" aria-label="Close" disabled={createProject.isPending} />
            </Dialog.CloseTrigger>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
