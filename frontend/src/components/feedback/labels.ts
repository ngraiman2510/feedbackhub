import type { FeedbackCategory, FeedbackStatus } from '@/types';

export interface Option<T extends string> {
  value: T;
  label: string;
}

export const CATEGORY_OPTIONS: Option<FeedbackCategory>[] = [
  { value: 'feature', label: 'Feature' },
  { value: 'bug', label: 'Bug' },
  { value: 'improvement', label: 'Improvement' },
];

export const STATUS_OPTIONS: Option<FeedbackStatus>[] = [
  { value: 'new', label: 'New' },
  { value: 'under_review', label: 'Under review' },
  { value: 'planned', label: 'Planned' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'declined', label: 'Declined' },
];

export function getLabel<T extends string>(options: Option<T>[], value: T): string {
  return options.find((option) => option.value === value)?.label ?? value;
}

/** Limits from the database columns, plus the form limit for descriptions. */
export const LIMITS = {
  title: 200,
  description: 5000,
  name: 100,
  email: 320,
  tag: 50,
  tagsPerItem: 20,
  search: 200,
};

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const dateTimeFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export const formatDate = (value: string): string => dateFormat.format(new Date(value));
export const formatDateTime = (value: string): string => dateTimeFormat.format(new Date(value));

/** The inbox address with one tag selected. */
export const tagFilterPath = (projectId: number, tag: string): string =>
  `/projects/${projectId}/feedback?${new URLSearchParams({ tag }).toString()}`;
