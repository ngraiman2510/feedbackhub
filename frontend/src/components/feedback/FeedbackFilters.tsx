import { Grid, GridItem } from '@chakra-ui/react';
import { SentimentFilter } from '@/components/sentiment/SentimentFilter';
import type { FeedbackFilterValues } from '@/types/feedback';
import { FilterSelect } from './FilterSelect';
import { CATEGORY_OPTIONS, STATUS_OPTIONS } from './labels';
import { SearchInput } from './SearchInput';
import { TagFilterInput } from './TagFilterInput';

interface FeedbackFiltersProps {
  filters: FeedbackFilterValues;
  tagSuggestions: string[];
  onChange: (changes: Record<string, string | null>, options?: { replace?: boolean }) => void;
}

export function FeedbackFilters({ filters, tagSuggestions, onChange }: FeedbackFiltersProps) {
  return (
    <Grid
      role="search"
      aria-label="Feedback"
      templateColumns={{
        base: 'repeat(2, minmax(0, 1fr))',
        md: 'repeat(4, minmax(0, 1fr))',
        xl: 'minmax(0, 2fr) repeat(4, minmax(0, 1fr))',
      }}
      gap="3"
    >
      <GridItem colSpan={{ base: 2, md: 4, xl: 1 }}>
        <SearchInput
          label="Search"
          placeholder="Title or description"
          value={filters.search}
          onChange={(search) => onChange({ search }, { replace: true })}
        />
      </GridItem>
      <FilterSelect
        label="Status"
        allLabel="All statuses"
        options={STATUS_OPTIONS}
        value={filters.status}
        onChange={(status) => onChange({ status })}
      />
      <FilterSelect
        label="Category"
        allLabel="All categories"
        options={CATEGORY_OPTIONS}
        value={filters.category}
        onChange={(category) => onChange({ category })}
      />
      <TagFilterInput
        value={filters.tag}
        suggestions={tagSuggestions}
        onChange={(tag) => onChange({ tag })}
      />
      <SentimentFilter
        value={filters.sentiment}
        onChange={(sentiment) => onChange({ sentiment })}
      />
    </Grid>
  );
}
