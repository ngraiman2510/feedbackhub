import { Badge, type BadgeProps } from '@chakra-ui/react';
import type { FeedbackStatus } from '@/types';
import { getLabel, STATUS_OPTIONS } from './labels';

/** From highlighted (needs a look), through ink (being worked on), to gray (finished). */
const STYLES: Record<FeedbackStatus, BadgeProps> = {
  new: { bg: 'marker.solid', color: 'marker.contrast' },
  under_review: { variant: 'outline', colorPalette: 'brand' },
  planned: { variant: 'subtle', colorPalette: 'brand' },
  in_progress: { variant: 'solid', colorPalette: 'brand' },
  shipped: { bg: 'bg.emphasized', color: 'fg' },
  declined: { variant: 'outline', color: 'fg.muted' },
};

export function StatusBadge({ status }: { status: FeedbackStatus }) {
  return (
    <Badge size="md" flexShrink="0" {...STYLES[status]}>
      {getLabel(STATUS_OPTIONS, status)}
    </Badge>
  );
}
