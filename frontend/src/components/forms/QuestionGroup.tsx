import { Box, Button, Fieldset } from '@chakra-ui/react';
import type { ReactNode } from 'react';

interface QuestionGroupProps {
  label: string;
  required: boolean;
  error?: string;
  /** Leave out when there is nothing to clear, or when an answer is required. */
  onClear?: () => void;
  children: ReactNode;
}

/** Links a question and its error to a group of radio buttons. */
export function QuestionGroup({ label, required, error, onClear, children }: QuestionGroupProps) {
  return (
    <Fieldset.Root
      role="radiogroup"
      invalid={Boolean(error)}
      aria-invalid={Boolean(error)}
      aria-required={required}
      gap="2"
    >
      <Fieldset.Legend
        mb="2"
        textStyle="sm"
        fontWeight="medium"
        color="fg"
        overflowWrap="anywhere"
        _invalid={{ color: 'fg' }}
      >
        {label}
        {required && (
          <Box as="span" color="fg.error" ml="1" aria-hidden>
            *
          </Box>
        )}
      </Fieldset.Legend>
      {children}
      {error && <Fieldset.ErrorText mt="0">{error}</Fieldset.ErrorText>}
      {onClear && (
        <Button type="button" variant="ghost" size="sm" alignSelf="flex-start" onClick={onClear}>
          Clear answer
        </Button>
      )}
    </Fieldset.Root>
  );
}
