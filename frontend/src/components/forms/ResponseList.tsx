import { Badge, Box, chakra, Flex, Heading, Link, Stack, Text } from '@chakra-ui/react';
import { StarRating } from '@/components/projects/StarRating';
import { SentimentBadge } from '@/components/sentiment/SentimentBadge';
import { AnimatedList } from '@/components/ui/AnimatedList';
import { GlassCard } from '@/components/ui/GlassCard';
import type { FormAnswer, FormField, FormResponse } from '@/types/form';
import { formatOption } from './formOptions';

interface ResponseListProps {
  responses: FormResponse[];
  /** The form's current questions. Answers to others belong to questions that were removed. */
  fields: FormField[];
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function ResponseList({ responses, fields }: ResponseListProps) {
  const fieldsById = new Map(fields.map((field) => [field.id, field]));
  return (
    <AnimatedList>
      {responses.map((response) => (
        <ResponseCard key={response.id} response={response} fieldsById={fieldsById} />
      ))}
    </AnimatedList>
  );
}

interface ResponseCardProps {
  response: FormResponse;
  fieldsById: Map<number, FormField>;
}

function ResponseCard({ response, fieldsById }: ResponseCardProps) {
  const { submitter_name: name, submitter_email: email, submitted_at, sentiment, answers } = response;
  return (
    <GlassCard as="article" interactive={false} p={{ base: '5', md: '6' }}>
      <Flex justify="space-between" align="flex-start" gap="3" wrap="wrap">
        <Box minW="0">
          <Heading as="h2" size="md" overflowWrap="anywhere">
            {name ?? email ?? 'Anonymous'}
          </Heading>
          <Flex columnGap="3" wrap="wrap" textStyle="sm" color="fg.muted">
            {email && (
              <Link href={`mailto:${email}`} color="brand.fg" overflowWrap="anywhere">
                {email}
              </Link>
            )}
            <time dateTime={submitted_at}>{dateFormat.format(new Date(submitted_at))}</time>
          </Flex>
        </Box>
        <SentimentBadge sentiment={sentiment} />
      </Flex>

      {answers.length > 0 ? (
        <Stack as="dl" gap="4" mt="5" pt="5" borderTopWidth="1px">
          {answers.map((answer) => (
            <Box key={answer.field_id}>
              <chakra.dt textStyle="sm" color="fg.muted" overflowWrap="anywhere">
                {answer.label}
                {!fieldsById.has(answer.field_id) && (
                  <Badge ml="2" variant="outline">
                    Removed question
                  </Badge>
                )}
              </chakra.dt>
              <chakra.dd mt="0.5" whiteSpace="pre-line" overflowWrap="anywhere">
                <Answer
                  answer={answer}
                  systemKey={fieldsById.get(answer.field_id)?.system_key ?? null}
                />
              </chakra.dd>
            </Box>
          ))}
        </Stack>
      ) : (
        <Text color="fg.muted" mt="4">
          No questions were answered.
        </Text>
      )}
    </GlassCard>
  );
}

function Answer({ answer, systemKey }: { answer: FormAnswer; systemKey: string | null }) {
  if (answer.field_type === 'rating' && typeof answer.value === 'number') {
    return <StarRating rating={answer.value} />;
  }
  return formatOption(String(answer.value), systemKey);
}
