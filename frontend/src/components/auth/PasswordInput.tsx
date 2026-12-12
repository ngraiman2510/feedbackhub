import { IconButton, InputGroup } from '@chakra-ui/react';
import { Eye, EyeOff } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { FormField } from '@/components/ui/FormField';
import { MotionInput } from '@/components/ui/motion';

interface PasswordInputProps {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'current-password' | 'new-password';
  error?: string;
  hint?: string;
}

/** A password field with a button that shows what was typed. */
export function PasswordInput({
  label,
  name,
  value,
  onChange,
  autoComplete,
  error,
  hint,
}: PasswordInputProps) {
  const [isVisible, setIsVisible] = useState(false);
  return (
    <FormField label={label} error={error} hint={hint} required>
      <InputGroup
        endElementProps={{ px: '1.5' }}
        endElement={
          <IconButton
            type="button"
            variant="ghost"
            size="sm"
            borderRadius="lg"
            color="fg.muted"
            aria-label={isVisible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
            onClick={() => setIsVisible((current) => !current)}
          >
            {isVisible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
          </IconButton>
        }
      >
        <MotionInput
          whileFocus={{ scale: 1.01 }}
          size="lg"
          borderRadius="xl"
          type={isVisible ? 'text' : 'password'}
          name={name}
          value={value}
          onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value)}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
      </InputGroup>
    </FormField>
  );
}
