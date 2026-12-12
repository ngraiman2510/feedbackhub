import { Flex, Text } from '@chakra-ui/react';
import { RetrySentimentButton } from '@/components/sentiment/RetrySentimentButton';
import type { SentimentResult } from '@/types';

interface FailedSentimentNoticeProps {
  projectId: number;
  /** The items on screen. Nothing shows unless one of them failed. */
  items: { sentiment: SentimentResult | null }[];
}

export function FailedSentimentNotice({ projectId, items }: FailedSentimentNoticeProps) {
  if (!items.some((item) => item.sentiment?.status === 'failed')) return null;
  return (
    <Flex
      align="center"
      justify="space-between"
      wrap="wrap"
      gap="3"
      p="4"
      borderRadius="xl"
      borderWidth="1px"
      borderColor="border.error"
      bg="bg.panel"
    >
      <Text textStyle="sm" flex="1" minW="48">
        AI couldn't check the sentiment of some items here. Retrying covers every failed item in
        this project.
      </Text>
      <RetrySentimentButton projectId={projectId} />
    </Flex>
  );
}
