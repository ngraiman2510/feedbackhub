import { useUpdateFeedback } from '@/hooks/useFeedback';
import { toaster } from '@/lib/toaster';
import type { Feedback } from '@/types/feedback';
import { ChoiceSelect } from './ChoiceSelect';
import { CATEGORY_OPTIONS, getLabel, STATUS_OPTIONS } from './labels';

/** Saves as soon as a status is picked, and goes back to the old one if that fails. */
export function StatusSelect({ feedback }: { feedback: Feedback }) {
  const { mutate, isPending, variables } = useUpdateFeedback(
    feedback.id,
    'The status was not changed',
  );
  return (
    <ChoiceSelect
      label="Status"
      options={STATUS_OPTIONS}
      value={(isPending && variables.status) || feedback.status}
      onChange={(status) =>
        mutate(
          { status },
          {
            onSuccess: () =>
              toaster.success({ title: `Status changed to ${getLabel(STATUS_OPTIONS, status)}` }),
          },
        )
      }
    />
  );
}

/** Saves as soon as a category is picked, and goes back to the old one if that fails. */
export function CategorySelect({ feedback }: { feedback: Feedback }) {
  const { mutate, isPending, variables } = useUpdateFeedback(
    feedback.id,
    'The category was not changed',
  );
  return (
    <ChoiceSelect
      label="Category"
      options={CATEGORY_OPTIONS}
      value={(isPending && variables.category) || feedback.category}
      onChange={(category) =>
        mutate(
          { category },
          {
            onSuccess: () =>
              toaster.success({
                title: `Category changed to ${getLabel(CATEGORY_OPTIONS, category)}`,
              }),
          },
        )
      }
    />
  );
}
