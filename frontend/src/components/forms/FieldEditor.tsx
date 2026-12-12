import {
  Badge,
  Box,
  Flex,
  Grid,
  IconButton,
  Input,
  NativeSelect,
  Stack,
  Switch,
  Text,
} from '@chakra-ui/react';
import { ArrowDown, ArrowUp, Lock, Trash2 } from 'lucide-react';
import { FormField } from '@/components/ui/FormField';
import type { FormPurpose } from '@/types';
import { createOption, type DraftField, type FieldErrors } from './formDraft';
import { FIELD_TYPE_ORDER, FIELD_TYPES, formatOption, isFieldType } from './formOptions';
import { OptionsEditor } from './OptionsEditor';

export type MoveDirection = 'up' | 'down';

export const fieldControlId = (key: number, control: 'label' | 'up' | 'down') =>
  `question-${key}-${control}`;

interface FieldEditorProps {
  field: DraftField;
  /** Counts from 0. */
  index: number;
  total: number;
  purpose: FormPurpose;
  errors?: FieldErrors;
  onChange: (changes: Partial<DraftField>) => void;
  onMove: (direction: MoveDirection) => void;
  onRemove: () => void;
}

const LOCK_REASONS: Record<FormPurpose, string> = {
  feedback:
    'Your feedback inbox needs this question. You can reword and move it, but not remove it, make it optional, or change its type.',
  review:
    'Every review needs this question. You can reword and move it, but not remove it, make it optional, or change its type.',
  survey: 'This question can be reworded and moved, but not removed.',
};

export function FieldEditor({
  field,
  index,
  total,
  purpose,
  errors = {},
  onChange,
  onMove,
  onRemove,
}: FieldEditorProps) {
  const isSystem = field.system_key !== null;
  const name = field.label.trim() ? `“${field.label.trim()}”` : `question ${index + 1}`;
  const { label: typeLabel, icon: TypeIcon } = FIELD_TYPES[field.field_type];

  const handleTypeChange = (value: string) => {
    if (!isFieldType(value)) return;
    const needsOptions = value === 'multiple_choice' && field.options.length === 0;
    onChange({
      field_type: value,
      ...(needsOptions && { options: [createOption(), createOption()] }),
    });
  };

  const moveButton = (direction: MoveDirection) => {
    const isAtEnd = direction === 'up' ? index === 0 : index === total - 1;
    return (
      <IconButton
        id={fieldControlId(field.key, direction)}
        type="button"
        size="sm"
        variant="ghost"
        aria-label={`Move ${name} ${direction}`}
        // Not `disabled`, which would drop keyboard focus when the question reaches the end.
        aria-disabled={isAtEnd}
        onClick={() => {
          if (!isAtEnd) onMove(direction);
        }}
      >
        {direction === 'up' ? <ArrowUp /> : <ArrowDown />}
      </IconButton>
    );
  };

  return (
    <Box
      role="group"
      aria-label={`Question ${index + 1} of ${total}`}
      p={{ base: '4', md: '5' }}
      bg="bg.panel"
      borderWidth="1px"
      borderRadius="2xl"
      transition="box-shadow 0.15s"
      _hover={{ boxShadow: 'md' }}
      _focusWithin={{ borderColor: 'brand.border', boxShadow: 'md' }}
    >
      <Stack gap="4">
        <Flex align="center" gap="2">
          <Text as="span" aria-hidden fontFamily="heading" fontWeight="bold" fontSize="xl" minW="6">
            {index + 1}
          </Text>
          {isSystem && (
            <Badge bg="marker.solid" color="marker.contrast">
              <Lock size={12} aria-hidden />
              Built in
            </Badge>
          )}
          <Flex ml="auto" gap="0.5">
            {moveButton('up')}
            {moveButton('down')}
            {!isSystem && (
              <IconButton
                type="button"
                size="sm"
                variant="ghost"
                colorPalette="red"
                aria-label={`Remove ${name}`}
                onClick={onRemove}
              >
                <Trash2 />
              </IconButton>
            )}
          </Flex>
        </Flex>

        <Grid
          templateColumns={{ base: 'minmax(0, 1fr)', sm: 'minmax(0, 2fr) minmax(0, 1fr)' }}
          gap="4"
        >
          <FormField id={fieldControlId(field.key, 'label')} label="Question" error={errors.label}>
            <Input
              value={field.label}
              placeholder="What would you like to ask?"
              onChange={(event) => onChange({ label: event.target.value })}
            />
          </FormField>
          {isSystem ? (
            <Box>
              <Text textStyle="sm" fontWeight="medium" mb="1.5">
                Answer type
              </Text>
              <Flex align="center" gap="2" minH="10" color="fg.muted">
                <TypeIcon size={16} aria-hidden />
                <Text>{typeLabel}, required</Text>
              </Flex>
            </Box>
          ) : (
            <FormField label="Answer type">
              <NativeSelect.Root>
                <NativeSelect.Field
                  value={field.field_type}
                  onChange={(event) => handleTypeChange(event.target.value)}
                >
                  {FIELD_TYPE_ORDER.map((type) => (
                    <option key={type} value={type}>
                      {FIELD_TYPES[type].label}
                    </option>
                  ))}
                </NativeSelect.Field>
                <NativeSelect.Indicator />
              </NativeSelect.Root>
            </FormField>
          )}
        </Grid>

        {errors.other && (
          <Text role="alert" textStyle="sm" fontWeight="medium" color="fg.error">
            {errors.other}
          </Text>
        )}

        {isSystem ? (
          <Stack gap="2" textStyle="sm" color="fg.muted">
            {field.options.length > 0 && (
              <Text>
                Options:{' '}
                {field.options.map((option) => formatOption(option.value, field.system_key)).join(', ')}
              </Text>
            )}
            <Text>{LOCK_REASONS[purpose]}</Text>
          </Stack>
        ) : (
          <>
            {field.field_type === 'multiple_choice' && (
              <OptionsEditor
                question={name}
                options={field.options}
                error={errors.options}
                onChange={(options) => onChange({ options })}
              />
            )}
            <Switch.Root
              alignSelf="flex-start"
              colorPalette="brand"
              checked={field.is_required}
              onCheckedChange={({ checked }) => onChange({ is_required: checked })}
            >
              <Switch.HiddenInput />
              <Switch.Control />
              <Switch.Label>People must answer this</Switch.Label>
            </Switch.Root>
          </>
        )}
      </Stack>
    </Box>
  );
}
