import { Field } from '@chakra-ui/react';
import type { ReactNode } from 'react';

export interface FormFieldProps {
  label?: ReactNode;
  error?: ReactNode;
  hint?: ReactNode;
  required?: boolean;
  disabled?: boolean;
  /** Id for the control. Generated when left out. */
  id?: string;
  /** One Chakra control: Input, Textarea, or NativeSelect.Field. */
  children: ReactNode;
}

/**
 * Links a label, hint, and error to one control. For a group of controls, such as radio
 * buttons or a rating, use Chakra's `Fieldset` with a `Fieldset.Legend` instead.
 */
export function FormField({
  label,
  error,
  hint,
  required,
  disabled,
  id,
  children,
}: FormFieldProps) {
  return (
    <Field.Root
      invalid={Boolean(error)}
      required={required}
      disabled={disabled}
      ids={id ? { control: id } : undefined}
    >
      {label && (
        <Field.Label>
          {label}
          <Field.RequiredIndicator />
        </Field.Label>
      )}
      {children}
      {hint && <Field.HelperText>{hint}</Field.HelperText>}
      {error && <Field.ErrorText>{error}</Field.ErrorText>}
    </Field.Root>
  );
}
