import { Flex, Icon } from '@chakra-ui/react';
import { Star } from 'lucide-react';

const STARS = [1, 2, 3, 4, 5];

/** A read-only rating. Filled and outlined stars differ in shape as well as color. */
export function StarRating({ rating }: { rating: number }) {
  return (
    <Flex role="img" aria-label={`Rated ${rating} out of 5 stars`} gap="0.5">
      {STARS.map((star) => (
        <Icon
          key={star}
          boxSize="5"
          color={star <= rating ? 'marker.fg' : 'border.control'}
          fill={star <= rating ? 'marker.solid' : 'none'}
          aria-hidden
        >
          <Star />
        </Icon>
      ))}
    </Flex>
  );
}
