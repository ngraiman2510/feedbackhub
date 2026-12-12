import { Button, Flex, Heading, Input, Stack, Text } from '@chakra-ui/react';
import { Copy, ExternalLink } from 'lucide-react';
import { useRef } from 'react';
import { GlassCard } from '@/components/ui/GlassCard';
import { toaster } from '@/lib/toaster';

export function PublicPageLink({ slug }: { slug: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const url = `${window.location.origin}/p/${slug}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toaster.success({ title: 'Link copied' });
    } catch {
      // The browser blocks copying without permission or HTTPS.
      inputRef.current?.select();
      toaster.error({
        title: "The link couldn't be copied",
        description: 'It is selected, so you can copy it yourself.',
      });
    }
  };

  return (
    <GlassCard interactive={false}>
      <Stack gap="4">
        <Stack gap="1">
          <Heading as="h2" size="lg">
            Your public page is on
          </Heading>
          <Text color="fg.muted">Share this link with customers. They don't need an account.</Text>
        </Stack>
        <Flex gap="3" direction={{ base: 'column', sm: 'row' }}>
          <Input
            ref={inputRef}
            readOnly
            aria-label="Public page link"
            value={url}
            onFocus={(event) => event.target.select()}
            flex={{ sm: '1' }}
            minW="0"
          />
          <Flex gap="3">
            <Button flex="1" onClick={() => void handleCopy()}>
              <Copy aria-hidden />
              Copy link
            </Button>
            <Button asChild flex="1" variant="outline">
              <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Open public page in a new tab">
                <ExternalLink aria-hidden />
                Open
              </a>
            </Button>
          </Flex>
        </Flex>
      </Stack>
    </GlassCard>
  );
}
