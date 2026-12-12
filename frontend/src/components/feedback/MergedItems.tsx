import { chakra, Flex, Heading, Stack, Text } from '@chakra-ui/react';
import { GitMerge } from 'lucide-react';
import { Link } from 'react-router-dom';
import { GlassCard } from '@/components/ui/GlassCard';
import { useFeedbackItem } from '@/hooks/useFeedback';
import type { MergedItem } from '@/types/feedback';
import { formatDate } from './labels';

const StyledLink = chakra(Link);

interface MergedItemsProps {
  items: MergedItem[];
  /** Passed on, so "Back to feedback" keeps its filters. */
  linkState: unknown;
}

export function MergedItems({ items, linkState }: MergedItemsProps) {
  if (items.length === 0) return null;
  return (
    <GlassCard interactive={false}>
      <Heading as="h2" size="lg">
        Merged into this item
      </Heading>
      <Text color="fg.muted" mt="1">
        {items.length === 1
          ? 'Someone else said the same thing.'
          : `${items.length} other items said the same thing.`}
      </Text>
      <Stack as="ul" role="list" listStyleType="none" gap="0" mt="4">
        {items.map((item) => (
          <Flex
            as="li"
            key={item.id}
            justify="space-between"
            wrap="wrap"
            columnGap="4"
            py="3"
            borderTopWidth="1px"
          >
            <StyledLink
              to={`/feedback/${item.id}`}
              state={linkState}
              color="brand.fg"
              fontWeight="medium"
              minW="0"
              overflowWrap="anywhere"
              borderRadius="sm"
              focusVisibleRing="outside"
              _hover={{ textDecoration: 'underline' }}
            >
              {item.title}
            </StyledLink>
            <Text as="span" color="fg.muted" textStyle="sm">
              <time dateTime={item.created_at}>{formatDate(item.created_at)}</time>
            </Text>
          </Flex>
        ))}
      </Stack>
    </GlassCard>
  );
}

/** Shown on an item that was merged, in place of the controls that no longer apply. */
export function MergedNotice({ targetId, linkState }: { targetId: number; linkState: unknown }) {
  // The title is a nicety. The link works without it.
  const { data: target } = useFeedbackItem(targetId);
  return (
    <Flex
      gap="3"
      p="4"
      borderRadius="xl"
      borderWidth="1px"
      borderColor="marker.border"
      bg="marker.subtle"
    >
      <Flex color="marker.fg" pt="0.5">
        <GitMerge size={20} aria-hidden />
      </Flex>
      <Text minW="0" overflowWrap="anywhere">
        This item was merged, so it can't be edited. See{' '}
        <StyledLink
          to={`/feedback/${targetId}`}
          state={linkState}
          color="brand.fg"
          fontWeight="semibold"
          textDecoration="underline"
          borderRadius="sm"
          focusVisibleRing="outside"
        >
          {target?.title ?? 'the item it was merged into'}
        </StyledLink>
        .
      </Text>
    </Flex>
  );
}
