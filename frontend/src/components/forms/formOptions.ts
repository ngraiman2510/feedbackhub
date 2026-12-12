import { AtSign, ClipboardList, Lightbulb, List, Star, TextInitial, Type } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { FieldType, FormPurpose } from '@/types';

interface PurposeInfo {
  label: string;
  description: string;
  /** What happens with the answers. */
  outcome: string;
  submitLabel: string;
  icon: LucideIcon;
}

export const PURPOSES: Record<FormPurpose, PurposeInfo> = {
  feedback: {
    label: 'Feedback',
    description: 'Collect feature requests, bug reports, and ideas for improvement.',
    outcome: 'Each response becomes an item in your feedback inbox.',
    submitLabel: 'Send feedback',
    icon: Lightbulb,
  },
  review: {
    label: 'Review',
    description: 'Ask customers for a star rating and a comment.',
    outcome: 'You approve each review before it appears on your public page.',
    submitLabel: 'Send review',
    icon: Star,
  },
  survey: {
    label: 'Survey',
    description: 'Ask your own questions, in your own order.',
    outcome: 'Answers stay together on the form’s Responses page.',
    submitLabel: 'Send answers',
    icon: ClipboardList,
  },
};

export const PURPOSE_ORDER: FormPurpose[] = ['feedback', 'review', 'survey'];

export const FIELD_TYPES: Record<FieldType, { label: string; icon: LucideIcon }> = {
  short_text: { label: 'Short text', icon: Type },
  long_text: { label: 'Long text', icon: TextInitial },
  rating: { label: 'Star rating', icon: Star },
  multiple_choice: { label: 'Multiple choice', icon: List },
  email: { label: 'Email address', icon: AtSign },
};

export const FIELD_TYPE_ORDER: FieldType[] = [
  'short_text',
  'long_text',
  'rating',
  'multiple_choice',
  'email',
];

export const isFieldType = (value: string): value is FieldType => value in FIELD_TYPES;

/** Feedback categories are stored in lowercase. Options people wrote are shown as written. */
export function formatOption(option: string, systemKey: string | null): string {
  return systemKey === 'category' ? option.charAt(0).toUpperCase() + option.slice(1) : option;
}

export const isEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

/** Counts characters the way the server does, so an emoji is not counted twice. */
export const countCharacters = (value: string): number => Array.from(value).length;

export const pluralize = (count: number, word: string): string =>
  `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`;
