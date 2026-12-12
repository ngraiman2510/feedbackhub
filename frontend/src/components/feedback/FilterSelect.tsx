import { NativeSelect } from '@chakra-ui/react';
import { FormField } from '@/components/ui/FormField';
import type { Option } from './labels';

interface FilterSelectProps<T extends string> {
  label: string;
  /** The choice that turns the filter off, for example "All statuses". */
  allLabel: string;
  options: Option<T>[];
  value: T | null;
  onChange: (value: T | null) => void;
}

export function FilterSelect<T extends string>({
  label,
  allLabel,
  options,
  value,
  onChange,
}: FilterSelectProps<T>) {
  return (
    <FormField label={label}>
      <NativeSelect.Root>
        <NativeSelect.Field
          value={value ?? ''}
          onChange={(event) =>
            onChange(options.find((option) => option.value === event.target.value)?.value ?? null)
          }
        >
          <option value="">{allLabel}</option>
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
