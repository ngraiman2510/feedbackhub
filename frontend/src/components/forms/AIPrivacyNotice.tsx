import { Flex, Text } from '@chakra-ui/react';
import { Sparkles } from 'lucide-react';

/** Tells customers that AI reads what they write, before they send it. */
export function AIPrivacyNotice() {
  return (
    <Flex gap="3" p="4" borderRadius="xl" bg="bg.muted" color="fg.muted" align="flex-start">
      <Sparkles size={18} aria-hidden />
      <Text textStyle="sm" flex="1">
        AI from OpenAI reads the text you write here to tell whether it is positive, neutral, or
        negative. It is not sent the name or email you enter under “About you”. Please leave private
        details out of your answers.
      </Text>
    </Flex>
  );
}
