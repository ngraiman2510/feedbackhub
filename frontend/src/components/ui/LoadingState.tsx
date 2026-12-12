import { Center, Spinner, Text } from '@chakra-ui/react';

export interface LoadingStateProps {
  label?: string;
}

export function LoadingState({ label = 'Loading' }: LoadingStateProps) {
  return (
    <Center role="status" flexDirection="column" gap="3" flex="1" w="full" minH="48" p="6">
      <Spinner color="brand.solid" borderWidth="3px" aria-hidden />
      <Text color="fg.muted" textStyle="sm">
        {label}
      </Text>
    </Center>
  );
}
