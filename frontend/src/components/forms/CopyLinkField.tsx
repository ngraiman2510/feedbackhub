import { Button, Flex, Input, Text } from '@chakra-ui/react';
import { Check, Copy } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

type CopyState = 'idle' | 'copied' | 'blocked';

const MESSAGES: Record<CopyState, string> = {
  idle: '',
  copied: 'Link copied.',
  blocked: 'Your browser did not allow copying. The link is selected, so you can copy it yourself.',
};

export function CopyLinkField({ label, url }: { label: string; url: string }) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<CopyState>('idle');

  useEffect(() => {
    if (state !== 'copied') return;
    const timer = setTimeout(() => setState('idle'), 3000);
    return () => clearTimeout(timer);
  }, [state]);

  const copy = async () => {
    try {
      // Missing on pages that are not served over HTTPS, which also lands in the catch.
      await navigator.clipboard.writeText(url);
      setState('copied');
    } catch {
      inputRef.current?.select();
      setState('blocked');
    }
  };

  return (
    <Flex direction="column" gap="2">
      <Text asChild textStyle="sm" fontWeight="medium">
        <label htmlFor={id}>{label}</label>
      </Text>
      <Flex gap="2" direction={{ base: 'column', sm: 'row' }}>
        <Input
          ref={inputRef}
          id={id}
          size="lg"
          readOnly
          value={url}
          onFocus={(event) => event.target.select()}
        />
        <Button size="lg" onClick={() => void copy()} flexShrink="0">
          {state === 'copied' ? <Check aria-hidden /> : <Copy aria-hidden />}
          {state === 'copied' ? 'Copied' : 'Copy link'}
        </Button>
      </Flex>
      <Text role="status" textStyle="sm" color="fg.muted" minH="5">
        {MESSAGES[state]}
      </Text>
    </Flex>
  );
}
