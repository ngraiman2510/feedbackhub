import { useParams } from 'react-router-dom';

/** Reads a numeric id from the URL. Returns null if it is missing or not a positive integer. */
export function useNumericParam(name: 'projectId' | 'formId' | 'feedbackId'): number | null {
  const value = Number(useParams()[name]);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}
