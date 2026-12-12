import { Button, Circle, Flex, Heading, Stack, Text } from '@chakra-ui/react';
import { Link } from 'react-router-dom';
import { AnimatedList } from '@/components/ui/AnimatedList';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';

interface GettingStartedProps {
  projectId: number;
  projectName: string;
  /** The dates on screen, in words. */
  dates: string;
  /** Undefined while the forms load, or if they could not be loaded. */
  hasForms: boolean | undefined;
  /** Left out when the longest quick range is already showing. */
  onShowLonger?: () => void;
}

const STEPS = [
  {
    title: 'Create a form',
    text: 'Ask for feedback, a star rating with a comment, or answers to your own questions.',
  },
  {
    title: 'Share the link or QR code',
    text: 'Put it in an email, on a receipt, or inside your product. Customers don’t need an account.',
  },
  {
    title: 'Come back here',
    text: 'Volume, ratings, and sentiment appear as soon as people respond.',
  },
];

/** Replaces the charts when a project has no activity for the chosen dates. */
export function GettingStarted({
  projectId,
  projectName,
  dates,
  hasForms,
  onShowLonger,
}: GettingStartedProps) {
  const forms = `/projects/${projectId}/forms`;
  return (
    <GlassCard interactive={false} p={{ base: '5', md: '10' }}>
      <Stack gap="8" maxW="2xl">
        <Stack gap="2">
          <Heading as="h2" size="2xl">
            {hasForms ? 'Nothing has come in for these dates' : 'Start collecting feedback'}
          </Heading>
          <Text color="fg.muted">
            {projectName} has no feedback, reviews, or responses for {dates}.{' '}
            {hasForms
              ? 'Share one of your forms to get some, or look at a longer period.'
              : 'Here is how to get the first ones.'}
          </Text>
        </Stack>
        <AnimatedList as="ol" gap="5">
          {STEPS.map(({ title, text }, index) => (
            <Flex key={title} gap="4">
              <Circle
                size="8"
                bg="marker.solid"
                color="marker.contrast"
                fontWeight="bold"
                aria-hidden
              >
                {index + 1}
              </Circle>
              <Stack gap="0.5">
                <Text fontWeight="semibold">{title}</Text>
                <Text color="fg.muted">{text}</Text>
              </Stack>
            </Flex>
          ))}
        </AnimatedList>
        <Flex wrap="wrap" gap="3" align="center">
          <GradientButton asChild>
            <Link to={hasForms === false ? `${forms}/new` : forms}>
              {hasForms === false ? 'Create a form' : 'Go to your forms'}
            </Link>
          </GradientButton>
          {onShowLonger && (
            <Button variant="outline" size="lg" borderRadius="full" onClick={onShowLonger}>
              Show the last 90 days
            </Button>
          )}
        </Flex>
      </Stack>
    </GlassCard>
  );
}
