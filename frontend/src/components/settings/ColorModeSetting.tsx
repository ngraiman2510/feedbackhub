import { Box, Heading, Icon, RadioCard, Text } from '@chakra-ui/react';
import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { useId } from 'react';
import { GlassCard } from '@/components/ui/GlassCard';
import type { ColorModePreference } from '@/context/ColorModeContext';
import { useColorMode } from '@/hooks/useColorMode';

const OPTIONS: { value: ColorModePreference; label: string; text: string; icon: LucideIcon }[] = [
  { value: 'light', label: 'Light', text: 'Dark text on a pale page', icon: Sun },
  { value: 'dark', label: 'Dark', text: 'Easier in a dim room', icon: Moon },
  { value: 'system', label: 'System', text: 'Follows your device', icon: Monitor },
];

export function ColorModeSetting() {
  const { preference, setPreference } = useColorMode();
  const titleId = useId();
  return (
    <GlassCard as="section" interactive={false}>
      <Heading as="h2" id={titleId} size="lg">
        Color mode
      </Heading>
      <Text color="fg.muted" mb="4">
        Choose how FeedbackHub looks. The page changes right away.
      </Text>
      <RadioCard.Root
        aria-labelledby={titleId}
        value={preference}
        onValueChange={({ value }) => {
          const option = OPTIONS.find((candidate) => candidate.value === value);
          if (option) setPreference(option.value);
        }}
      >
        <Box display="grid" gap="3" gridTemplateColumns={{ sm: 'repeat(3, minmax(0, 1fr))' }}>
          {OPTIONS.map(({ value, label, text, icon }) => (
            <RadioCard.Item key={value} value={value} cursor="pointer" _hover={{ bg: 'bg.muted' }}>
              <RadioCard.ItemHiddenInput />
              <RadioCard.ItemControl>
                <RadioCard.ItemContent>
                  <Icon as={icon} boxSize="5" color="brand.fg" aria-hidden />
                  <RadioCard.ItemText>{label}</RadioCard.ItemText>
                  <RadioCard.ItemDescription>{text}</RadioCard.ItemDescription>
                </RadioCard.ItemContent>
                <RadioCard.ItemIndicator />
              </RadioCard.ItemControl>
            </RadioCard.Item>
          ))}
        </Box>
      </RadioCard.Root>
    </GlassCard>
  );
}
