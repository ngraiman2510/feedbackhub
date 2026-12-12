import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useDeleteForm } from '@/hooks/useForms';
import { toaster } from '@/lib/toaster';
import { getErrorMessage } from '@/services/api';
import type { FormListItem } from '@/types/form';
import { pluralize } from './formOptions';

interface DeleteFormDialogProps {
  /** The form to ask about, or null when the dialog is closed. */
  form: FormListItem | null;
  onClose: () => void;
  onDeleted: () => void;
}

export function DeleteFormDialog({ form, onClose, onDeleted }: DeleteFormDialogProps) {
  const deleteForm = useDeleteForm();

  const handleConfirm = () => {
    if (!form) return;
    deleteForm.mutate(form.id, {
      onSuccess: () => {
        toaster.success({ title: 'Form deleted' });
        onDeleted();
      },
      onError: (error) => {
        toaster.error({ title: 'The form was not deleted', description: getErrorMessage(error) });
      },
    });
  };

  const responses = form?.response_count
    ? ` and its ${pluralize(form.response_count, 'response')}`
    : '';
  const kept =
    form?.purpose === 'survey'
      ? ''
      : ` ${form?.purpose === 'review' ? 'Reviews' : 'Feedback'} made from its responses will stay.`;

  return (
    <ConfirmDialog
      open={form !== null}
      title="Delete this form?"
      description={`“${form?.title ?? ''}”${responses} will be deleted for good, and its link and QR code will stop working.${kept}`}
      confirmLabel="Delete form"
      isLoading={deleteForm.isPending}
      onConfirm={handleConfirm}
      onClose={onClose}
    />
  );
}
