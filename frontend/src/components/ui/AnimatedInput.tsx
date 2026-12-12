import type { MotionProps } from 'framer-motion';
import { forwardRef, type InputHTMLAttributes } from 'react';
import { FormField } from './FormField';
import { MotionInput } from './motion';

export interface AnimatedInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, keyof MotionProps | 'size' | 'color' | 'height' | 'width'> {
  label?: string;
  error?: string;
  hint?: string;
}

export const AnimatedInput = forwardRef<HTMLInputElement, AnimatedInputProps>(
  function AnimatedInput({ label, error, hint, id, required, disabled, ...props }, ref) {
    return (
      <FormField
        label={label}
        error={error}
        hint={hint}
        id={id}
        required={required}
        disabled={disabled}
      >
        <MotionInput
          ref={ref}
          whileFocus={{ scale: 1.01 }}
          size="lg"
          borderRadius="xl"
          {...props}
        />
      </FormField>
    );
  },
);
