import axios from 'axios';
import { getErrorMessage } from '@/services/api';

/** Explains why a response was not sent, for a customer who may never have used the app. */
export function describeSubmitError(error: unknown): { title: string; message: string } {
  const status = axios.isAxiosError(error) ? error.response?.status : undefined;
  if (status === 429) {
    return {
      title: 'That was a lot at once',
      message:
        'We received several responses from your connection in a short time. Your answers are still here. Please wait a minute, then send them again.',
    };
  }
  if (status === 404) {
    return {
      title: 'This form was just closed',
      message:
        'It stopped accepting responses while you were writing. Your answers are still here if you want to copy them.',
    };
  }
  return { title: 'Your answers were not sent', message: getErrorMessage(error) };
}
