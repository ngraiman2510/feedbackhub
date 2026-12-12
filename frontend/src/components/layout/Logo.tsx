import { Box, chakra } from '@chakra-ui/react';

/** The wordmark, with "Hub" swiped by a highlighter. */
export function Logo() {
  return (
    <chakra.span
      display="inline-flex"
      alignItems="baseline"
      fontFamily="heading"
      fontWeight="bold"
      fontSize="xl"
      letterSpacing="tight"
      whiteSpace="nowrap"
    >
      Feedback
      <Box as="span" bg="marker.solid" color="marker.contrast" px="1" ml="0.5" borderRadius="xs">
        Hub
      </Box>
    </chakra.span>
  );
}
