import { Box, Button, Fieldset, Flex, IconButton, Input, Stack } from '@chakra-ui/react';
import { Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createOption, MAX_OPTIONS, type DraftOption } from './formDraft';

interface OptionsEditorProps {
  /** The question these belong to, for screen readers. */
  question: string;
  options: DraftOption[];
  error?: string;
  onChange: (options: DraftOption[]) => void;
}

const optionId = (key: number) => `option-${key}`;

export function OptionsEditor({ question, options, error, onChange }: OptionsEditorProps) {
  const [focusTarget, setFocusTarget] = useState<{ key: number } | null>(null);
  const canAdd = options.length < MAX_OPTIONS;

  useEffect(() => {
    if (focusTarget) document.getElementById(optionId(focusTarget.key))?.focus();
  }, [focusTarget]);

  const addAfter = (index: number) => {
    if (!canAdd) return;
    const option = createOption();
    onChange(options.toSpliced(index + 1, 0, option));
    setFocusTarget({ key: option.key });
  };

  const remove = (index: number) => {
    const remaining = options.toSpliced(index, 1);
    onChange(remaining);
    const neighbor = remaining[Math.min(index, remaining.length - 1)];
    if (neighbor) setFocusTarget({ key: neighbor.key });
  };

  return (
    <Fieldset.Root invalid={Boolean(error)} gap="2">
      <Fieldset.Legend textStyle="sm" fontWeight="medium" color="fg" mb="2">
        Options
      </Fieldset.Legend>
      <Stack gap="2">
        {options.map((option, index) => (
          <Flex key={option.key} gap="2" align="center">
            <Box
              aria-hidden
              boxSize="4"
              flexShrink="0"
              borderWidth="1px"
              borderColor="border.control"
              borderRadius="full"
            />
            <Input
              id={optionId(option.key)}
              aria-label={`Option ${index + 1} for ${question}`}
              placeholder={`Option ${index + 1}`}
              value={option.value}
              onChange={(event) =>
                onChange(options.with(index, { ...option, value: event.target.value }))
              }
              onKeyDown={(event) => {
                // Enter adds the next option, except while an input method is composing text.
                if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
                event.preventDefault();
                addAfter(index);
              }}
            />
            <IconButton
              type="button"
              variant="ghost"
              aria-label={`Remove option ${index + 1} from ${question}`}
              disabled={options.length <= 1}
              onClick={() => remove(index)}
            >
              <X />
            </IconButton>
          </Flex>
        ))}
      </Stack>
      <Button
        type="button"
        variant="ghost"
        colorPalette="brand"
        size="sm"
        alignSelf="flex-start"
        disabled={!canAdd}
        onClick={() => addAfter(options.length - 1)}
      >
        <Plus aria-hidden />
        {canAdd ? 'Add option' : `${MAX_OPTIONS} options is the most`}
      </Button>
      {error && <Fieldset.ErrorText mt="0">{error}</Fieldset.ErrorText>}
    </Fieldset.Root>
  );
}
