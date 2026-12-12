import { Box, Flex, Text } from '@chakra-ui/react';

export interface ChartTooltipRow {
  name: string;
  value: string;
  /** Theme color of the line next to the name. */
  token?: string;
}

export interface ChartTooltipProps {
  title: string;
  rows: ChartTooltipRow[];
}

/** Shown on hover, touch, and while moving through a chart with the arrow keys. */
export function ChartTooltip({ title, rows }: ChartTooltipProps) {
  return (
    <Box
      role="status"
      bg="bg.panel"
      borderWidth="1px"
      borderColor="border.emphasized"
      borderRadius="lg"
      boxShadow="md"
      px="3"
      py="2"
      maxW="60"
      textStyle="sm"
    >
      <Text color="fg.muted" mb="1" overflowWrap="anywhere">
        {title}
      </Text>
      {rows.map(({ name, value, token }) => (
        <Flex key={name} align="center" gap="2">
          {token && <Box w="3" h="0.5" borderRadius="full" bg={token} flexShrink="0" />}
          <Text fontWeight="semibold">{value}</Text>
          <Text color="fg.muted">{name}</Text>
        </Flex>
      ))}
    </Box>
  );
}
