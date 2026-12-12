import { useState } from 'react';

/**
 * Text being typed for a value that lives elsewhere, such as in the URL. The draft follows changes
 * made from outside (the back button, "Clear filters"), but not the echo of its own commits, so a
 * slow update never erases what was typed in the meantime.
 */
export function useDraftValue(value: string, onCommit: (value: string) => void) {
  const [draft, setDraft] = useState(value);
  const [previousValue, setPreviousValue] = useState(value);
  const [committed, setCommitted] = useState(value);

  if (value !== previousValue) {
    setPreviousValue(value);
    if (value !== committed) {
      setCommitted(value);
      setDraft(value);
    }
  }

  const commit = (next: string) => {
    const trimmed = next.trim();
    if (trimmed === committed) return;
    setCommitted(trimmed);
    onCommit(trimmed);
  };

  return { draft, setDraft, commit };
}
