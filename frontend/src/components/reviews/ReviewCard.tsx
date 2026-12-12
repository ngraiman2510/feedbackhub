import { Badge, Button, Flex, IconButton, Text, type BadgeProps } from '@chakra-ui/react';
import { Check, Clock, Trash2, X, type LucideIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { formatDate } from '@/components/feedback/labels';
import { StarRating } from '@/components/projects/StarRating';
import { SentimentBadge } from '@/components/sentiment/SentimentBadge';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { MotionButton } from '@/components/ui/motion';
import { useUpdateReviewStatus } from '@/hooks/useReviews';
import { toaster } from '@/lib/toaster';
import { getErrorMessage } from '@/services/api';
import type { ReviewStatus } from '@/types';
import type { Review } from '@/types/review';

const STATUS_BADGES: Record<ReviewStatus, BadgeProps & { label: string; icon: LucideIcon }> = {
  pending: { label: 'Waiting for you', icon: Clock, bg: 'marker.solid', color: 'marker.contrast' },
  approved: { label: 'Approved', icon: Check, variant: 'subtle', colorPalette: 'brand' },
  rejected: { label: 'Rejected', icon: X, variant: 'outline', color: 'fg.muted' },
};

/** Roughly eight lines. Longer comments are folded so one review can't fill the page. */
const LONG_COMMENT = 480;
const isLong = (comment: string): boolean =>
  comment.length > LONG_COMMENT || comment.split('\n').length > 8;

/** Lets the page move focus to a card. */
export const getReviewElementId = (reviewId: number): string => `review-${reviewId}`;

interface ReviewCardProps {
  review: Review;
  /** Runs after the list shows the new status. The review may have left a filtered list. */
  onModerated: (reviewId: number) => void;
  onDelete: (review: Review) => void;
}

export function ReviewCard({ review, onModerated, onDelete }: ReviewCardProps) {
  const { mutateAsync, isPending, variables } = useUpdateReviewStatus();
  const [isExpanded, setIsExpanded] = useState(false);
  const commentId = useId();
  const { label, icon: StatusIcon, ...badgeStyle } = STATUS_BADGES[review.status];
  const reviewer = review.reviewer_name ?? 'a customer';
  const canFold = isLong(review.comment);

  const moderate = async (status: 'approved' | 'rejected') => {
    const isApproval = status === 'approved';
    try {
      // Awaited rather than using `mutate` callbacks, which are skipped once this card is gone.
      await mutateAsync({ reviewId: review.id, status });
    } catch (error) {
      toaster.error({
        title: isApproval ? 'The review was not approved' : 'The review was not rejected',
        description: getErrorMessage(error),
      });
      return;
    }
    toaster.success(
      isApproval
        ? { title: 'Review approved', description: 'It can now appear on your public page.' }
        : { title: 'Review rejected', description: "It won't appear on your public page." },
    );
    onModerated(review.id);
  };

  return (
    <GlassCard
      as="article"
      id={getReviewElementId(review.id)}
      tabIndex={-1}
      focusVisibleRing="outside"
      aria-label={`Review from ${reviewer}`}
      interactive={false}
      h="full"
      p="5"
      display="flex"
      flexDirection="column"
      gap="3"
      transitionProperty="box-shadow, border-color"
      transitionDuration="fast"
      _hover={{ boxShadow: 'lg', borderColor: 'brand.border' }}
    >
      <Flex justify="space-between" align="center" wrap="wrap" gap="2">
        <StarRating rating={review.rating} />
        <Badge size="md" {...badgeStyle}>
          <StatusIcon size={12} aria-hidden />
          {label}
        </Badge>
      </Flex>

      <Flex direction="column" align="flex-start" gap="2" flex="1">
        <Text
          id={commentId}
          whiteSpace="pre-wrap"
          overflowWrap="anywhere"
          maxW="full"
          lineClamp={canFold && !isExpanded ? 8 : undefined}
        >
          {review.comment}
        </Text>
        {canFold && (
          <Button
            size="sm"
            variant="plain"
            px="0"
            color="brand.fg"
            aria-expanded={isExpanded}
            aria-controls={commentId}
            onClick={() => setIsExpanded(!isExpanded)}
          >
            {isExpanded ? 'Show less' : 'Show all'}
          </Button>
        )}
      </Flex>

      <Flex wrap="wrap" align="center" columnGap="3" rowGap="2" textStyle="sm" color="fg.muted">
        <Text as="span" fontWeight="semibold" color="fg" overflowWrap="anywhere">
          {review.reviewer_name ?? 'A customer'}
        </Text>
        <time dateTime={review.created_at}>{formatDate(review.created_at)}</time>
        <SentimentBadge sentiment={review.sentiment} />
      </Flex>

      <Flex align="center" gap="2" borderTopWidth="1px" pt="4">
        {review.status !== 'approved' && (
          <GradientButton
            type="button"
            size="sm"
            aria-label={`Approve review from ${reviewer}`}
            disabled={isPending}
            loading={isPending && variables.status === 'approved'}
            onClick={() => void moderate('approved')}
          >
            <Check aria-hidden />
            Approve
          </GradientButton>
        )}
        {review.status !== 'rejected' && (
          <MotionButton
            type="button"
            size="sm"
            variant="outline"
            borderRadius="full"
            px="5"
            whileHover={isPending ? undefined : { y: -2 }}
            whileTap={isPending ? undefined : { scale: 0.98 }}
            aria-label={`Reject review from ${reviewer}`}
            disabled={isPending}
            loading={isPending && variables.status === 'rejected'}
            loadingText="Reject"
            onClick={() => void moderate('rejected')}
          >
            <X aria-hidden />
            Reject
          </MotionButton>
        )}
        <IconButton
          ms="auto"
          size="sm"
          variant="ghost"
          colorPalette="red"
          aria-label={`Delete review from ${reviewer}`}
          disabled={isPending}
          onClick={() => onDelete(review)}
        >
          <Trash2 aria-hidden />
        </IconButton>
      </Flex>
    </GlassCard>
  );
}
