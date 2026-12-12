import { chakra, Flex, Heading, Text } from '@chakra-ui/react';
import { GitMerge } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { SentimentBadge } from '@/components/sentiment/SentimentBadge';
import { GlassCard } from '@/components/ui/GlassCard';
import type { Feedback } from '@/types/feedback';
import { CategoryIcon } from './CategoryIcon';
import { CATEGORY_OPTIONS, formatDate, getLabel } from './labels';
import { StatusBadge } from './StatusBadge';
import { TAG_ACTION_STYLE, TAG_STYLE } from './tagStyles';

const StyledLink = chakra(Link);

interface FeedbackCardProps {
  feedback: Feedback;
  /** The tag the inbox is filtered by, if any. */
  activeTag: string;
  onTagClick: (tag: string) => void;
}

export function FeedbackCard({ feedback, activeTag, onTagClick }: FeedbackCardProps) {
  const { search } = useLocation();
  const isNew = feedback.status === 'new';

  return (
    <GlassCard
      as="article"
      // A row this wide would jump around if it grew on hover, so only its shadow and edge change.
      interactive={false}
      position="relative"
      p={{ base: '4', md: '5' }}
      transitionProperty="box-shadow, border-color"
      transitionDuration="fast"
      _hover={{ boxShadow: 'lg', borderColor: 'brand.border' }}
    >
      <Flex gap="4">
        <Flex hideBelow="sm">
          <CategoryIcon category={feedback.category} />
        </Flex>
        <Flex direction="column" gap="2" flex="1" minW="0">
          <Flex justify="space-between" align="flex-start" gap="3">
            <Heading
              as="h2"
              size="md"
              fontWeight={isNew ? 'bold' : 'medium'}
              overflowWrap="anywhere"
              minW="0"
            >
              {/* The link covers the whole card. Tags sit above it. */}
              <StyledLink
                to={`/feedback/${feedback.id}`}
                state={{ inboxSearch: search }}
                _before={{ content: '""', position: 'absolute', inset: '0', borderRadius: '2xl' }}
                _hover={{ color: 'brand.fg' }}
                _focusVisible={{
                  outline: 'none',
                  _before: {
                    outlineWidth: '2px',
                    outlineStyle: 'solid',
                    outlineColor: 'brand.focusRing',
                    outlineOffset: '2px',
                  },
                }}
              >
                {feedback.title}
              </StyledLink>
            </Heading>
            <StatusBadge status={feedback.status} />
          </Flex>

          {feedback.description && (
            <Text color="fg.muted" textStyle="sm" lineClamp="2" overflowWrap="anywhere">
              {feedback.description}
            </Text>
          )}

          <Flex wrap="wrap" align="center" columnGap="2" rowGap="2">
            <SentimentBadge sentiment={feedback.sentiment} />
            {feedback.tags.map((tag) => {
              const isActive = tag.toLowerCase() === activeTag.toLowerCase();
              return (
                <chakra.button
                  key={tag}
                  type="button"
                  aria-label={`Filter by tag: ${tag}`}
                  aria-pressed={isActive}
                  onClick={() => onTagClick(isActive ? '' : tag)}
                  position="relative"
                  {...TAG_STYLE}
                  {...TAG_ACTION_STYLE}
                  _pressed={{ bg: 'brand.solid', color: 'brand.contrast', borderColor: 'brand.solid' }}
                >
                  <Text as="span" truncate>
                    {tag}
                  </Text>
                </chakra.button>
              );
            })}
          </Flex>

          <Flex wrap="wrap" columnGap="4" rowGap="1" textStyle="sm" color="fg.muted">
            <Text as="span" fontWeight="medium" color="fg">
              {getLabel(CATEGORY_OPTIONS, feedback.category)}
            </Text>
            <Text as="span" overflowWrap="anywhere">
              {feedback.submitter_name ?? feedback.submitter_email ?? 'Anonymous'}
            </Text>
            <time dateTime={feedback.created_at}>{formatDate(feedback.created_at)}</time>
            {feedback.merged_count > 0 && (
              <Flex as="span" align="center" gap="1.5">
                <GitMerge size={14} aria-hidden />
                {feedback.merged_count} merged
              </Flex>
            )}
          </Flex>
        </Flex>
      </Flex>
    </GlassCard>
  );
}
