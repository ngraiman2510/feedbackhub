import { Flex, Text } from '@chakra-ui/react';
import { GlassCard } from '@/components/ui/GlassCard';
import type { PublicReview } from '@/types/project';
import { StarRating } from './StarRating';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

export function PublicReviewCard({ review }: { review: PublicReview }) {
  return (
    <GlassCard as="article" h="full" p="5" display="flex" flexDirection="column" gap="3">
      <StarRating rating={review.rating} />
      <Text flex="1" whiteSpace="pre-line" overflowWrap="anywhere">
        {review.comment}
      </Text>
      <Flex wrap="wrap" columnGap="2" textStyle="sm" color="fg.muted">
        <Text fontWeight="semibold" color="fg" overflowWrap="anywhere">
          {review.reviewer_name ?? 'A customer'}
        </Text>
        <time dateTime={review.created_at}>{dateFormat.format(new Date(review.created_at))}</time>
      </Flex>
    </GlassCard>
  );
}
