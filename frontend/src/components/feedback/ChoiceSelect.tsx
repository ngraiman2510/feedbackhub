import { NativeSelect } from '@chakra-ui/react';
import { FormField } from '@/components/ui/FormField';
import type { Option } from './labels';

interface ChoiceSelectProps<T extends string> {
  label: string;
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  error?: string;
}

/** A labeled select that always has a value. */
export function ChoiceSelect<T extends string>({
  label,
  options,
  value,
  onChange,
  error,
}: ChoiceSelectProps<T>) {
  return (
    <FormField label={label} error={error}>
      <NativeSelect.Root>
        <NativeSelect.Field
          value={value}
          onChange={(event) => {
            const choice = options.find((option) => option.value === event.target.value);
            if (choice) onChange(choice.value);
          }}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </NativeSelect.Field>
        <NativeSelect.Indicator />
      </NativeSelect.Root>
    </FormField>
  );
}
