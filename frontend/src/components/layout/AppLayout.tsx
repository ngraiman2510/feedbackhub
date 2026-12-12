import { Box, CloseButton, Drawer, Flex, IconButton, Link, Portal } from '@chakra-ui/react';
import { Menu } from 'lucide-react';
import { Suspense, useContext, useState } from 'react';
import { Link as RouterLink, Outlet, useLocation } from 'react-router-dom';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { LoadingState } from '@/components/ui/LoadingState';
import { CurrentProjectContext, CurrentProjectProvider } from '@/context/CurrentProjectContext';
import { useNumericParam } from '@/hooks/useNumericParam';
import { Logo } from './Logo';
import { MainNav } from './MainNav';
import { ProjectNav } from './ProjectNav';

/** The frame around every logged-in page. App.tsx applies it, so pages do not render it. */
export function AppLayout() {
  return (
    <CurrentProjectProvider>
      <AppFrame />
    </CurrentProjectProvider>
  );
}

function AppFrame() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { pathname } = useLocation();
  const projectIdFromUrl = useNumericParam('projectId');
  const projectIdFromPage = useContext(CurrentProjectContext)?.projectId ?? null;
  const projectId = projectIdFromUrl ?? projectIdFromPage;

  return (
    <Flex minH="100dvh" direction={{ base: 'column', md: 'row' }}>
      <Link
        href="#main-content"
        position="absolute"
        top="2"
        left="2"
        zIndex="skipNav"
        px="4"
        py="2"
        bg="bg.panel"
        borderRadius="md"
        boxShadow="md"
        transform="translateY(-200%)"
        _focusVisible={{ transform: 'none' }}
      >
        Skip to content
      </Link>

      <Flex
        as="header"
        hideFrom="md"
        align="center"
        justify="space-between"
        px="4"
        py="2"
        bg="bg.panel"
        borderBottomWidth="1px"
      >
        <RouterLink to="/dashboard" aria-label="FeedbackHub dashboard">
          <Logo />
        </RouterLink>
        <Drawer.Root
          placement="start"
          open={isMenuOpen}
          onOpenChange={(details) => setIsMenuOpen(details.open)}
        >
          <Drawer.Trigger asChild>
            <IconButton variant="ghost" aria-label="Open menu">
              <Menu />
            </IconButton>
          </Drawer.Trigger>
          <Portal>
            <Drawer.Backdrop />
            <Drawer.Positioner>
              <Drawer.Content>
                <Drawer.Header>
                  <Drawer.Title>Menu</Drawer.Title>
                </Drawer.Header>
                <Drawer.Body display="flex" pb="6">
                  <MainNav onNavigate={() => setIsMenuOpen(false)} />
                </Drawer.Body>
                <Drawer.CloseTrigger asChild>
                  <CloseButton size="sm" aria-label="Close menu" />
                </Drawer.CloseTrigger>
              </Drawer.Content>
            </Drawer.Positioner>
          </Portal>
        </Drawer.Root>
      </Flex>

      <Flex
        as="aside"
        hideBelow="md"
        direction="column"
        gap="8"
        w="60"
        flexShrink="0"
        h="100dvh"
        position="sticky"
        top="0"
        overflowY="auto"
        px="4"
        py="6"
        bg="bg.panel"
        borderRightWidth="1px"
      >
        <Box px="3">
          <RouterLink to="/dashboard" aria-label="FeedbackHub dashboard">
            <Logo />
          </RouterLink>
        </Box>
        <MainNav />
      </Flex>

      <Flex direction="column" flex="1" minW="0">
        {projectId !== null && <ProjectNav projectId={projectId} />}
        <Flex
          as="main"
          id="main-content"
          tabIndex={-1}
          outline="none"
          direction="column"
          flex="1"
          w="full"
          maxW="7xl"
          mx="auto"
          px={{ base: '4', md: '8' }}
          py={{ base: '6', md: '8' }}
        >
          <ErrorBoundary resetKey={pathname}>
            <Suspense fallback={<LoadingState />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </Flex>
      </Flex>
    </Flex>
  );
}
