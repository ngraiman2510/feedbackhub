import { Box, Flex, Heading, Stack, Text } from '@chakra-ui/react';
import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '@/components/layout/Logo';
import { MeshBackground } from '@/components/layout/MeshBackground';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { GlassCard } from '@/components/ui/GlassCard';
import { AuthShowcase } from './AuthShowcase';

interface AuthLayoutProps {
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  /** Shown under the card, usually a link to another page. */
  footer?: ReactNode;
  /** Adds the illustration on wide screens. */
  hasShowcase?: boolean;
  /**
   * Moves focus to the title on mount. Use it, with its own `key`, for a result that replaces a
   * form, so keyboard and screen reader users are taken to it.
   */
  focusTitle?: boolean;
}

/** The frame for every page about logging in. */
export function AuthLayout({
  title,
  description,
  children,
  footer,
  hasShowcase = false,
  focusTitle = false,
}: AuthLayoutProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (focusTitle) titleRef.current?.focus();
  }, [focusTitle]);

  return (
    <PageWrapper title={title} display="flex">
      <MeshBackground />
      <Flex
        flex="1"
        align="center"
        justify="center"
        gap={{ lg: '16', xl: '28' }}
        px={{ base: '4', md: '8' }}
        py={{ base: '8', md: '12' }}
      >
        {hasShowcase && (
          <Box hideBelow="lg" flex="1" maxW="md">
            <AuthShowcase />
          </Box>
        )}
        <Stack w="full" maxW="md" gap="6">
          <Box alignSelf={{ base: 'center', lg: hasShowcase ? 'flex-start' : 'center' }}>
            <Link to="/" aria-label="FeedbackHub home">
              <Logo />
            </Link>
          </Box>
          <GlassCard interactive={false} p={{ base: '6', sm: '8' }}>
            <Stack gap="6">
              <Stack gap="2">
                <Heading as="h1" size="3xl" ref={titleRef} tabIndex={focusTitle ? -1 : undefined} outline="none">
                  {title}
                </Heading>
                {description && <Text color="fg.muted">{description}</Text>}
              </Stack>
              {children}
            </Stack>
          </GlassCard>
          {footer && (
            <Text textAlign="center" color="fg.muted">
              {footer}
            </Text>
          )}
        </Stack>
      </Flex>
    </PageWrapper>
  );
}
