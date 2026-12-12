import { NativeSelect } from '@chakra-ui/react';
import { FormField } from '@/components/ui/FormField';
import type { SentimentLabel, SentimentResult } from '@/types';

export interface SentimentFilterProps {
  value: SentimentResult['label'];
  /** Receives null for "All sentiment". */
  onChange: (value: SentimentResult['label']) => void;
}

const OPTIONS: { value: SentimentLabel; text: string }[] = [
  { value: 'positive', text: 'Positive' },
  { value: 'neutral', text: 'Neutral' },
  { value: 'negative', text: 'Negative' },
];

export function SentimentFilter({ value, onChange }: SentimentFilterProps) {
  return (
    <FormField label="Sentiment">
      <NativeSelect.Root>
        <NativeSelect.Field
          value={value ?? ''}
          onChange={(event) =>
            onChange(OPTIONS.find((option) => option.value === event.target.value)?.value ?? null)
          }
        >
          <option value="">All sentiment</option>
          {OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.text}
            </option>
          ))}
        </NativeSelect.Field>
        <NativeSelect.Indicator />
      </NativeSelect.Root>
    </FormField>
  );
}
