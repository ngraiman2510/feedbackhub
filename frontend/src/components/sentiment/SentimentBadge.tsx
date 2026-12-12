import { Badge, Icon, VisuallyHidden, type BadgeProps } from '@chakra-ui/react';
import { CircleAlert, Frown, LoaderCircle, Meh, Smile, type LucideIcon } from 'lucide-react';
import type { SentimentLabel, SentimentResult } from '@/types';

export interface SentimentBadgeProps {
  /** Null means there was no text to analyze, and shows nothing. */
  sentiment: SentimentResult | null;
}

const LABELS: Record<SentimentLabel, { text: string; icon: LucideIcon }> = {
  positive: { text: 'Positive', icon: Smile },
  neutral: { text: 'Neutral', icon: Meh },
  negative: { text: 'Negative', icon: Frown },
};

const BADGE_STYLE = {
  size: 'md',
  borderWidth: '1px',
  borderRadius: 'full',
  flexShrink: '0',
} satisfies BadgeProps;

const scoreFormat = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });

/** Rounds first, so a tiny negative score reads as 0 and not as minus 0. */
function formatScore(score: number): { visible: string; spoken: string } {
  const rounded = Math.round(score * 100) / 100;
  const size = scoreFormat.format(Math.abs(rounded));
  if (rounded === 0) return { visible: size, spoken: size };
  return rounded > 0
    ? { visible: `+${size}`, spoken: `plus ${size}` }
    : { visible: `−${size}`, spoken: `minus ${size}` };
}

export function SentimentBadge({ sentiment }: SentimentBadgeProps) {
  if (!sentiment) return null;
  const { status, label, score } = sentiment;

  if (status === 'pending') {
    return (
      <Badge {...BADGE_STYLE} bg="bg.subtle" color="fg.muted" borderColor="border.emphasized">
        <Icon asChild boxSize="3.5" animation="spin" _motionReduce={{ animation: 'none' }}>
          <LoaderCircle aria-hidden />
        </Icon>
        AI is checking
        <VisuallyHidden> the sentiment</VisuallyHidden>
      </Badge>
    );
  }

  if (status === 'failed' || !label) {
    return (
      <Badge {...BADGE_STYLE} bg="bg.panel" color="fg.error" borderColor="border.error">
        <Icon asChild boxSize="3.5">
          <CircleAlert aria-hidden />
        </Icon>
        AI check failed
        <VisuallyHidden>, so there is no sentiment</VisuallyHidden>
      </Badge>
    );
  }

  const { text, icon: LabelIcon } = LABELS[label];
  const formattedScore = score === null ? null : formatScore(score);
  return (
    <Badge
      {...BADGE_STYLE}
      bg={`sentiment.${label}.subtle`}
      color={`sentiment.${label}.fg`}
      borderColor={`sentiment.${label}.border`}
      title="Labeled by AI. Scores run from −1 (very negative) to +1 (very positive)."
    >
      <Icon asChild boxSize="3.5">
        <LabelIcon aria-hidden />
      </Icon>
      <span>
        AI<VisuallyHidden> sentiment</VisuallyHidden>:
      </span>
      <span>{text}</span>
      {formattedScore && (
        <>
          <span aria-hidden>{formattedScore.visible}</span>
          <VisuallyHidden>
            , score {formattedScore.spoken} on a scale from minus 1 to plus 1
          </VisuallyHidden>
        </>
      )}
    </Badge>
  );
}
