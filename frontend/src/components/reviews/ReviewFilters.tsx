import { Grid } from '@chakra-ui/react';
import { FilterSelect } from '@/components/feedback/FilterSelect';
import type { Option } from '@/components/feedback/labels';
import { SentimentFilter } from '@/components/sentiment/SentimentFilter';
import type { ReviewStatus } from '@/types';
import type { ReviewFilterValues } from '@/types/review';

const STATUS_OPTIONS: Option<ReviewStatus>[] = [
  { value: 'pending', label: 'Waiting for you' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
];

const RATING_OPTIONS: Option<string>[] = [
  { value: '5', label: '5 stars' },
  { value: '4', label: '4 stars' },
  { value: '3', label: '3 stars' },
  { value: '2', label: '2 stars' },
  { value: '1', label: '1 star' },
];

interface ReviewFiltersProps {
  filters: ReviewFilterValues;
  onChange: (changes: Record<string, string | null>) => void;
}

export function ReviewFilters({ filters, onChange }: ReviewFiltersProps) {
  return (
    <Grid
      role="search"
      aria-label="Reviews"
      templateColumns={{ base: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 14rem))' }}
      gap="3"
    >
      <FilterSelect
        label="Status"
        allLabel="All statuses"
        options={STATUS_OPTIONS}
        value={filters.status}
        onChange={(status) => onChange({ status })}
      />
      <FilterSelect
        label="Rating"
        allLabel="Any rating"
        options={RATING_OPTIONS}
        value={filters.rating === null ? null : String(filters.rating)}
        onChange={(rating) => onChange({ rating })}
      />
      <SentimentFilter
        value={filters.sentiment}
        onChange={(sentiment) => onChange({ sentiment })}
      />
    </Grid>
  );
}
