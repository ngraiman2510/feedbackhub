import { Input, InputGroup } from '@chakra-ui/react';
import { Search } from 'lucide-react';
import { useEffect, useEffectEvent } from 'react';
import { FormField } from '@/components/ui/FormField';
import { LIMITS } from './labels';
import { useDraftValue } from './useDraftValue';

const DEBOUNCE_MS = 300;

interface SearchInputProps {
  label: string;
  placeholder?: string;
  value: string;
  /** Called with trimmed text once typing pauses. */
  onChange: (value: string) => void;
}

export function SearchInput({ label, placeholder, value, onChange }: SearchInputProps) {
  const { draft, setDraft, commit } = useDraftValue(value, onChange);
  const commitLatest = useEffectEvent(commit);

  useEffect(() => {
    const timer = setTimeout(() => commitLatest(draft), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [draft]);

  return (
    <FormField label={label}>
      <InputGroup startElement={<Search size={16} aria-hidden />}>
        <Input
          type="search"
          placeholder={placeholder}
          maxLength={LIMITS.search}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
      </InputGroup>
    </FormField>
  );
}
