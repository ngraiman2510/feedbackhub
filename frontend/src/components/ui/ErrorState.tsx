import { Button, Center, Heading, Text } from '@chakra-ui/react';
import { RotateCw } from 'lucide-react';
import { getErrorMessage } from '@/services/api';

export interface ErrorStateProps {
  title?: string;
  /** Text to show. Takes priority over `error`. */
  message?: string;
  /** Anything thrown by the API client, such as a React Query `error`. */
  error?: unknown;
  onRetry?: () => void;
  isRetrying?: boolean;
}

export function ErrorState({
  title = 'This could not be loaded',
  message,
  error,
  onRetry,
  isRetrying,
}: ErrorStateProps) {
  return (
    <Center role="alert" flexDirection="column" gap="3" flex="1" w="full" minH="48" p="6">
      <Heading as="h2" size="lg">
        {title}
      </Heading>
      <Text color="fg.muted" textAlign="center" maxW="45ch">
        {message ?? getErrorMessage(error)}
      </Text>
      {onRetry && (
        <Button variant="outline" onClick={onRetry} loading={isRetrying} loadingText="Trying again" mt="2">
          <RotateCw aria-hidden />
          Try again
        </Button>
      )}
    </Center>
  );
}
