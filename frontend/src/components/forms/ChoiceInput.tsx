import { chakra, Stack } from '@chakra-ui/react';
import { useId, useRef } from 'react';
import { formatOption } from './formOptions';
import { QuestionGroup } from './QuestionGroup';

export interface ChoiceInputProps {
  /** Id of the first option, so the form can move focus to it. */
  id?: string;
  label: string;
  options: string[];
  systemKey: string | null;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  error?: string;
}

export function ChoiceInput({
  id,
  label,
  options,
  systemKey,
  value,
  onChange,
  required = false,
  error,
}: ChoiceInputProps) {
  const name = useId();
  const firstRef = useRef<HTMLInputElement>(null);

  const handleClear = () => {
    onChange('');
    firstRef.current?.focus();
  };

  return (
    <QuestionGroup
      label={label}
      required={required}
      error={error}
      onClear={!required && value ? handleClear : undefined}
    >
      <Stack gap="2">
        {options.map((option, index) => (
          <chakra.label
            // The builder's preview can briefly hold two equal options while someone types.
            key={`${index}-${option}`}
            display="flex"
            alignItems="center"
            gap="3"
            minH="12"
            px="4"
            py="2.5"
            borderWidth="1px"
            borderColor="border.control"
            borderRadius="xl"
            bg="bg.panel"
            cursor="pointer"
            transition="background 0.15s"
            _hover={{ bg: 'bg.subtle' }}
            css={{
              '&:has(:checked)': {
                bg: 'brand.subtle',
                borderColor: 'brand.solid',
                boxShadow: 'inset 0 0 0 1px {colors.brand.solid}',
              },
              '&:has(:focus-visible)': {
                outline: '2px solid {colors.brand.focusRing}',
                outlineOffset: '2px',
              },
            }}
          >
            <chakra.input
              ref={index === 0 ? firstRef : undefined}
              id={index === 0 ? id : undefined}
              type="radio"
              name={name}
              value={option}
              checked={value === option}
              required={required}
              onChange={() => onChange(option)}
              boxSize="5"
              flexShrink="0"
              accentColor="brand.solid"
              outline="none"
            />
            <chakra.span minW="0" overflowWrap="anywhere">
              {formatOption(option, systemKey)}
            </chakra.span>
          </chakra.label>
        ))}
      </Stack>
    </QuestionGroup>
  );
}
