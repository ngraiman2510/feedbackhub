import { Flex } from '@chakra-ui/react';
import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { LoadingState } from '@/components/ui/LoadingState';

/** Full-height frame without navigation, for login and customer-facing pages. */
export function PublicLayout() {
  return (
    <Flex as="main" direction="column" minH="100dvh">
      <Suspense fallback={<LoadingState />}>
        <Outlet />
      </Suspense>
    </Flex>
  );
}
