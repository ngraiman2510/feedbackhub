import { Button, Center, Heading, Stack, Text } from '@chakra-ui/react';
import { Check } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { FormPurpose } from '@/types';

interface ThankYouProps {
  projectName: string;
  purpose: FormPurpose;
  onStartAgain: () => void;
}

const NEXT_STEPS: Record<FormPurpose, (projectName: string) => string> = {
  feedback: (projectName) => `Your feedback is now with ${projectName}.`,
  review: (projectName) => `Your review is now with ${projectName}. They may publish it.`,
  survey: (projectName) => `Your answers are now with ${projectName}.`,
};

export function ThankYou({ projectName, purpose, onStartAgain }: ThankYouProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  // The form is gone, so move focus here. Screen readers then announce the result.
  useEffect(() => {
    headingRef.current?.focus();
    window.scrollTo({ top: 0 });
  }, []);

  return (
    <Stack align="center" textAlign="center" gap="4" py={{ base: '8', md: '12' }}>
      <Center boxSize="16" borderRadius="full" bg="marker.solid" color="marker.contrast" aria-hidden>
        <Check size={32} strokeWidth={2.5} />
      </Center>
      <Heading as="h1" size="4xl" ref={headingRef} tabIndex={-1} outline="none">
        Thank you!
      </Heading>
      <Text color="fg.muted" textStyle="lg" maxW="40ch" overflowWrap="anywhere">
        {NEXT_STEPS[purpose](projectName)}
      </Text>
      <Button variant="ghost" size="lg" colorPalette="brand" onClick={onStartAgain}>
        Send another response
      </Button>
    </Stack>
  );
}
