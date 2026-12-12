import { Input } from '@chakra-ui/react';
import { useId } from 'react';
import { FormField } from '@/components/ui/FormField';
import { LIMITS } from './labels';
import { useDraftValue } from './useDraftValue';

interface TagFilterInputProps {
  value: string;
  /** Tags to suggest. Any other tag can be typed. */
  suggestions: string[];
  onChange: (value: string) => void;
}

/**
 * The API matches whole tags, so this applies on Enter, on leaving the field, or when the text
 * is a known tag, and not while a tag is half typed.
 */
export function TagFilterInput({ value, suggestions, onChange }: TagFilterInputProps) {
  const listId = useId();
  const { draft, setDraft, commit } = useDraftValue(value, onChange);

  return (
    <FormField label="Tag">
      <Input
        type="search"
        list={listId}
        placeholder="Any tag"
        autoComplete="off"
        maxLength={LIMITS.tag}
        value={draft}
        onChange={(event) => {
          const text = event.target.value;
          setDraft(text);
          if (text === '' || suggestions.includes(text)) commit(text);
        }}
        onBlur={() => commit(draft)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) commit(draft);
        }}
      />
      <datalist id={listId}>
        {suggestions.map((tag) => (
          <option key={tag} value={tag} />
        ))}
      </datalist>
    </FormField>
  );
}
