import { EmptyState as ChakraEmptyState } from '@chakra-ui/react';
import { MessageSquareDashed } from 'lucide-react';
import type { ReactNode } from 'react';

export interface EmptyStateProps {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  /** Usually a GradientButton for the next step. */
  action?: ReactNode;
}

export function EmptyState({ title, description, icon, action }: EmptyStateProps) {
  return (
    <ChakraEmptyState.Root>
      <ChakraEmptyState.Content>
        <ChakraEmptyState.Indicator color="brand.fg" aria-hidden>
          {icon ?? <MessageSquareDashed />}
        </ChakraEmptyState.Indicator>
        <ChakraEmptyState.Title as="h2" fontFamily="heading">
          {title}
        </ChakraEmptyState.Title>
        {description && (
          <ChakraEmptyState.Description textAlign="center" maxW="45ch">
            {description}
          </ChakraEmptyState.Description>
        )}
        {action}
      </ChakraEmptyState.Content>
    </ChakraEmptyState.Root>
  );
}
