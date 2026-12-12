import { Link, Skeleton, Text, VisuallyHidden } from '@chakra-ui/react';
import { Link as RouterLink } from 'react-router-dom';
import { GlassCard } from '@/components/ui/GlassCard';

export interface StatCardProps {
  label: string;
  /** Leave undefined while loading. */
  value: string | undefined;
  /** Explains the number, such as "out of 5". */
  note?: string;
  link?: { to: string; text: string };
  isStale?: boolean;
}

export function StatCard({ label, value, note, link, isStale = false }: StatCardProps) {
  return (
    <GlassCard
      h="full"
      p={{ base: '4', md: '5' }}
      display="flex"
      flexDirection="column"
      aria-busy={value === undefined || isStale}
    >
      <Text color="fg.muted" textStyle="sm">
        {label}
      </Text>
      {value === undefined ? (
        <Skeleton h="10" w="20" my="1">
          <VisuallyHidden>Loading</VisuallyHidden>
        </Skeleton>
      ) : (
        <Text
          fontFamily="heading"
          fontWeight="bold"
          textStyle={{ base: '3xl', md: '4xl' }}
          opacity={isStale ? 0.5 : 1}
        >
          {value}
        </Text>
      )}
      {note && (
        <Text color="fg.muted" textStyle="sm">
          {note}
        </Text>
      )}
      {link && (
        <Link asChild color="brand.fg" textStyle="sm" mt="auto" pt="1" alignSelf="flex-start">
          <RouterLink to={link.to}>{link.text}</RouterLink>
        </Link>
      )}
    </GlassCard>
  );
}
