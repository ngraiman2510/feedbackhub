import { Center } from '@chakra-ui/react';
import { Bug, Lightbulb, Wrench, type LucideIcon } from 'lucide-react';
import type { FeedbackCategory } from '@/types';

const ICONS: Record<FeedbackCategory, LucideIcon> = {
  feature: Lightbulb,
  bug: Bug,
  improvement: Wrench,
};

/** A different shape for each category. Decorative: show the category's name nearby. */
export function CategoryIcon({ category }: { category: FeedbackCategory }) {
  const Icon = ICONS[category];
  return (
    <Center
      aria-hidden
      boxSize="10"
      flexShrink="0"
      borderRadius="lg"
      bg="brand.subtle"
      color="brand.fg"
    >
      <Icon size={18} />
    </Center>
  );
}
