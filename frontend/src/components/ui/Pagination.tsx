import { ButtonGroup, Flex, IconButton, Pagination as ChakraPagination } from '@chakra-ui/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface PaginationProps {
  /** Starts at 1, like the API. */
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}

/** Renders nothing when everything fits on one page. */
export function Pagination({ page, pageSize, total, onPageChange }: PaginationProps) {
  if (total <= pageSize && page === 1) return null;
  return (
    <ChakraPagination.Root
      count={total}
      pageSize={pageSize}
      page={page}
      onPageChange={(details) => onPageChange(details.page)}
    >
      <Flex align="center" justify="space-between" wrap="wrap" gap="3">
        <ChakraPagination.PageText format="long" color="fg.muted" />
        <ButtonGroup variant="ghost" size="sm" gap="1">
          <ChakraPagination.PrevTrigger asChild>
            <IconButton aria-label="Previous page">
              <ChevronLeft />
            </IconButton>
          </ChakraPagination.PrevTrigger>
          <ChakraPagination.Items
            render={(item) => (
              <IconButton variant={{ base: 'ghost', _selected: 'solid' }}>{item.value}</IconButton>
            )}
          />
          <ChakraPagination.NextTrigger asChild>
            <IconButton aria-label="Next page">
              <ChevronRight />
            </IconButton>
          </ChakraPagination.NextTrigger>
        </ButtonGroup>
      </Flex>
    </ChakraPagination.Root>
  );
}
