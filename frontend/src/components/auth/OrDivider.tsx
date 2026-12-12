import { HStack, Separator, Text } from '@chakra-ui/react';

export function OrDivider() {
  return (
    <HStack gap="4">
      <Separator flex="1" />
      <Text flexShrink="0" textStyle="sm" color="fg.muted">
        or
      </Text>
      <Separator flex="1" />
    </HStack>
  );
}
