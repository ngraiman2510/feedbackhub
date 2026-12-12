import { Box, chakra, Flex, Stack, Text } from '@chakra-ui/react';
import { CornerDownRight } from 'lucide-react';

/** Text marked with the highlighter, like "Hub" in the logo. */
function Highlight({ children }: { children: string }) {
  return (
    <Box
      as="span"
      bg="marker.solid"
      color="marker.contrast"
      px="1"
      borderRadius="xs"
      css={{ boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' }}
    >
      {children}
    </Box>
  );
}

/** Beside the login and registration forms on wide screens: a marked-up page of feedback. */
export function AuthShowcase() {
  return (
    <Stack gap="10" maxW="md">
      <Stack gap="4">
        <Text fontFamily="heading" fontSize="5xl" fontWeight="bold" lineHeight="1.1" letterSpacing="tight">
          Find the sentence that matters.
        </Text>
        <Text color="fg.muted" fontSize="lg">
          Share a form, collect replies from your customers, and see what to fix next.
        </Text>
      </Stack>

      {/* An illustration, not a real customer's words. */}
      <Box aria-hidden position="relative" pe="6" pb="6">
        <Box
          position="absolute"
          inset="0"
          ms="6"
          mt="6"
          bg="brand.muted"
          borderRadius="2xl"
          transform="rotate(2deg)"
        />
        <Box
          position="relative"
          bg="bg.panel"
          borderWidth="1px"
          borderRadius="2xl"
          boxShadow="lg"
          p="7"
          transform="rotate(-1.5deg)"
        >
          <Text fontSize="lg" lineHeight="1.9">
            The new invoices look great. But <Highlight>I can’t find the export button</Highlight>{' '}
            on my phone, so I wait until I’m back at my desk.
          </Text>
          <Flex mt="5" align="center" gap="2" color="brand.fg" fontWeight="semibold">
            <CornerDownRight size={18} />
            <chakra.span>Move export to the top. Ship it this week.</chakra.span>
          </Flex>
        </Box>
      </Box>
    </Stack>
  );
}
