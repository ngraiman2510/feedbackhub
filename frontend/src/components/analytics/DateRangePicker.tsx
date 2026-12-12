import { Box, Button, chakra, Flex, Input, SegmentGroup, Text } from '@chakra-ui/react';
import { useId, useState, type FormEvent } from 'react';
import { FormField } from '@/components/ui/FormField';
import type { DateRange } from '@/types/analytics';
import {
  PRESET_DAYS,
  validateRange,
  type PresetDays,
  type RangeChoice,
  type RangeErrors,
} from './dateRange';

export interface DateRangePickerProps {
  choice: RangeChoice;
  range: DateRange;
  /** Today in UTC. */
  today: string;
  onPresetChange: (days: PresetDays) => void;
  onCustomChange: (range: DateRange) => void;
}

const OPTIONS = [
  ...PRESET_DAYS.map((days) => ({ value: String(days), label: `${days} days` })),
  { value: 'custom', label: 'Custom' },
];

export function DateRangePicker({
  choice,
  range,
  today,
  onPresetChange,
  onCustomChange,
}: DateRangePickerProps) {
  const labelId = useId();
  // Choosing Custom only opens the form. The charts change when dates are applied.
  const [isCustomOpen, setIsCustomOpen] = useState(false);
  const showsForm = isCustomOpen || choice === 'custom';

  const handleChange = (value: string | null) => {
    const days = PRESET_DAYS.find((preset) => String(preset) === value);
    setIsCustomOpen(days === undefined);
    if (days !== undefined) onPresetChange(days);
  };

  return (
    <Flex wrap="wrap" gap="4" align="flex-start">
      <Box>
        <Text id={labelId} textStyle="sm" fontWeight="medium" mb="1.5">
          Dates (UTC)
        </Text>
        <SegmentGroup.Root
          aria-labelledby={labelId}
          value={showsForm ? 'custom' : String(choice)}
          onValueChange={({ value }) => handleChange(value)}
        >
          <SegmentGroup.Indicator bg="brand.solid" />
          <SegmentGroup.Items items={OPTIONS} px={{ base: '3', sm: '4' }} cursor="pointer"
            _checked={{ color: 'brand.contrast' }}
          />
        </SegmentGroup.Root>
      </Box>
      {showsForm && (
        <CustomRangeForm
          // Start again from the dates on screen when they change.
          key={`${range.from} ${range.to}`}
          range={range}
          today={today}
          onApply={(next) => {
            setIsCustomOpen(false);
            onCustomChange(next);
          }}
        />
      )}
    </Flex>
  );
}

interface CustomRangeFormProps {
  range: DateRange;
  today: string;
  onApply: (range: DateRange) => void;
}

function CustomRangeForm({ range, today, onApply }: CustomRangeFormProps) {
  const [draft, setDraft] = useState(range);
  const [errors, setErrors] = useState<RangeErrors>({});

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const found = validateRange(draft, today);
    setErrors(found);
    if (Object.keys(found).length === 0) onApply(draft);
  };

  const change = (key: keyof DateRange, value: string) => {
    setDraft({ ...draft, [key]: value });
    setErrors({});
  };

  return (
    <chakra.form
      // Our own messages explain the problem better than the browser's.
      noValidate
      aria-label="Custom dates"
      onSubmit={handleSubmit}
      display="flex"
      flexWrap="wrap"
      gap="3"
      alignItems="flex-start"
    >
      <Box w="40">
        <FormField label="From" error={errors.from}>
          <Input
            type="date"
            max={today}
            value={draft.from}
            onChange={({ target }) => change('from', target.value)}
          />
        </FormField>
      </Box>
      <Box w="40">
        <FormField label="To" error={errors.to}>
          <Input
            type="date"
            max={today}
            value={draft.to}
            onChange={({ target }) => change('to', target.value)}
          />
        </FormField>
      </Box>
      {/* Lines up with the inputs, below their labels, unless it wraps on a phone. */}
      <Button type="submit" variant="outline" mt={{ sm: '1.625rem' }}>
        Apply dates
      </Button>
    </chakra.form>
  );
}
