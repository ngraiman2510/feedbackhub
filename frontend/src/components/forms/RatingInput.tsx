import { chakra, Flex, Icon, Text } from '@chakra-ui/react';
import { Star } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { QuestionGroup } from './QuestionGroup';

const STARS = [1, 2, 3, 4, 5];
const MEANINGS = ['', 'Very poor', 'Poor', 'Okay', 'Good', 'Excellent'];

export interface RatingInputProps {
  /** Id of the first star, so the form can move focus to it. */
  id?: string;
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  required?: boolean;
  error?: string;
}

/** Five radio buttons drawn as stars, so the arrow keys work as they do for any radio group. */
export function RatingInput({
  id,
  label,
  value,
  onChange,
  required = false,
  error,
}: RatingInputProps) {
  const name = useId();
  const firstRef = useRef<HTMLInputElement>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const shown = hovered ?? value ?? 0;

  const handleClear = () => {
    onChange(null);
    firstRef.current?.focus();
  };

  return (
    <QuestionGroup
      label={label}
      required={required}
      error={error}
      onClear={!required && value !== null ? handleClear : undefined}
    >
      <Flex align="center" wrap="wrap" columnGap="4" rowGap="1">
        <Flex w="full" maxW="72" onPointerLeave={() => setHovered(null)}>
          {STARS.map((star) => (
            <chakra.label
              key={star}
              position="relative"
              flex="1"
              h="14"
              display="flex"
              alignItems="center"
              justifyContent="center"
              cursor="pointer"
              borderRadius="lg"
              transition="transform 0.15s"
              _active={{ transform: 'scale(0.9)' }}
              css={{
                '&:has(:focus-visible)': {
                  outline: '2px solid {colors.brand.focusRing}',
                  outlineOffset: '-2px',
                },
              }}
              // Touch screens report a hover that would stay after the tap.
              onPointerEnter={(event) => {
                if (event.pointerType === 'mouse') setHovered(star);
              }}
            >
              <chakra.input
                ref={star === 1 ? firstRef : undefined}
                id={star === 1 ? id : undefined}
                type="radio"
                name={name}
                value={star}
                checked={value === star}
                required={required}
                onChange={() => onChange(star)}
                aria-label={`${star} ${star === 1 ? 'star' : 'stars'}, ${MEANINGS[star]}`}
                srOnly
              />
              <Icon
                aria-hidden
                boxSize="10"
                color={star <= shown ? 'marker.fg' : 'border.control'}
                fill={star <= shown ? 'marker.solid' : 'none'}
              >
                <Star strokeWidth={1.5} />
              </Icon>
            </chakra.label>
          ))}
        </Flex>
        <Text textStyle="sm" color="fg.muted" aria-hidden minH="5">
          {shown > 0 ? `${shown} of 5: ${MEANINGS[shown]}` : 'Tap a star'}
        </Text>
      </Flex>
    </QuestionGroup>
  );
}
