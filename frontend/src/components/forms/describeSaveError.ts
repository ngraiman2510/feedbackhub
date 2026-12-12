import axios from 'axios';
import { getErrorCode, getErrorMessage } from '@/services/api';

export interface SaveError {
  title: string;
  message: string;
}

/** Explains why a form was not saved, and what to do about it. */
export function describeSaveError(error: unknown, isCreating: boolean): SaveError {
  const message = getErrorMessage(error);
  switch (getErrorCode(error)) {
    case 'FIELD_HAS_ANSWERS':
      return {
        title: 'A question with answers can’t change its type',
        message: `${message.replace(/\.$/, '')}. Change it back to its old type and save again. To ask it another way, remove it and add a new question. The answers you already have stay on the Responses page.`,
      };
    case 'SYSTEM_FIELD':
      return {
        title: 'A built-in question can only be reworded or moved',
        message: `${message.replace(/\.$/, '')}. Reload the page to start again from the saved form.`,
      };
    case 'INVALID_FIELDS':
      return {
        title: 'The questions need a change before saving',
        message: `${message.replace(/\.$/, '')}. A survey needs at least one question, and a form can have up to 50. If you edited this form in another tab, reload the page and try again.`,
      };
    default:
  }
  // No answer does not mean that nothing happened. Trying again blindly could make a second form.
  if (isCreating && axios.isAxiosError(error) && !error.response) {
    return {
      title: 'We can’t tell if the form was created',
      message: `${message} Before you do, look in your list of forms in another tab, in case it is already there.`,
    };
  }
  return {
    title: isCreating ? 'The form was not created' : 'Your changes were not saved',
    message,
  };
}
