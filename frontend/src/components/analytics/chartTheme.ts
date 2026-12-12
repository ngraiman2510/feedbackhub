import { Frown, Meh, Smile, type LucideIcon } from 'lucide-react';
import { system } from '@/theme';
import type { FeedbackCategory, FormPurpose, SentimentLabel } from '@/types';

/** A theme color as a CSS variable, for SVG. It follows light and dark mode by itself. */
const color = (token: string): string => system.token.var(`colors.${token}`);

export const CHART_COLORS = {
  series: color('brand.solid'),
  grid: color('border'),
  cursor: color('border.emphasized'),
  hover: color('bg.muted'),
  surface: color('bg.panel'),
  text: color('fg'),
  mutedText: color('fg.muted'),
};

function describeSentiment(label: SentimentLabel, name: string, icon: LucideIcon) {
  const token = `sentiment.${label}.solid`;
  /** `token` is for Chakra props and `color` for SVG. */
  return { label, name, icon, token, color: color(token) };
}

export const SENTIMENTS = [
  describeSentiment('positive', 'Positive', Smile),
  describeSentiment('neutral', 'Neutral', Meh),
  describeSentiment('negative', 'Negative', Frown),
];

export const CATEGORY_NAMES: Record<FeedbackCategory, string> = {
  feature: 'Feature',
  bug: 'Bug',
  improvement: 'Improvement',
};

export const PURPOSE_NAMES: Record<FormPurpose, string> = {
  feedback: 'Feedback',
  review: 'Review',
  survey: 'Survey',
};

export const AXIS_TICK = { fill: CHART_COLORS.mutedText };
