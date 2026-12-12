import { Heading, Link, Stack, Text } from '@chakra-ui/react';
import type { ReactNode } from 'react';
import { RetrySentimentButton } from '@/components/sentiment/RetrySentimentButton';
import { SentimentBadge } from '@/components/sentiment/SentimentBadge';
import { GlassCard } from '@/components/ui/GlassCard';
import { useUpdateFeedback } from '@/hooks/useFeedback';
import type { FeedbackDetail } from '@/types/feedback';
import {
  CATEGORY_OPTIONS,
  formatDateTime,
  getLabel,
  STATUS_OPTIONS,
  tagFilterPath,
} from './labels';
import { CategorySelect, StatusSelect } from './StatusSelect';
import { TagEditor, TagLinks } from './TagEditor';

/** Encodes the address, because characters such as "?" could add recipients or a subject. */
const mailtoLink = (email: string): string =>
  `mailto:${encodeURIComponent(email).replaceAll('%40', '@')}`;

interface FeedbackSidebarProps {
  feedback: FeedbackDetail;
  isReadOnly: boolean;
}

export function FeedbackSidebar({ feedback, isReadOnly }: FeedbackSidebarProps) {
  const { submitter_name: name, submitter_email: email, sentiment } = feedback;
  const getTagPath = (tag: string) => tagFilterPath(feedback.project_id, tag);

  return (
    <Stack gap="5">
      <GlassCard interactive={false} p="5">
        <Stack gap="5">
          {isReadOnly ? (
            <>
              <Detail label="Status">{getLabel(STATUS_OPTIONS, feedback.status)}</Detail>
              <Detail label="Category">{getLabel(CATEGORY_OPTIONS, feedback.category)}</Detail>
              <Detail label="Tags">
                {feedback.tags.length > 0 ? (
                  <TagLinks tags={feedback.tags} getTagPath={getTagPath} />
                ) : (
                  'None'
                )}
              </Detail>
            </>
          ) : (
            <>
              <StatusSelect feedback={feedback} />
              <CategorySelect feedback={feedback} />
              <SavedTags feedback={feedback} getTagPath={getTagPath} />
            </>
          )}
        </Stack>
      </GlassCard>

      <GlassCard interactive={false} p="5">
        <Stack gap="5">
          <Detail label="From">
            <Text overflowWrap="anywhere">{name ?? (email ? null : 'Anonymous')}</Text>
            {email && (
              <Link href={mailtoLink(email)} color="brand.fg" overflowWrap="anywhere">
                {email}
              </Link>
            )}
          </Detail>
          <Detail label="Received">
            <time dateTime={feedback.created_at}>{formatDateTime(feedback.created_at)}</time>
          </Detail>
          <Detail label="Sentiment">
            {sentiment ? <SentimentBadge sentiment={sentiment} /> : 'Not checked'}
            {sentiment?.status === 'failed' && (
              <Stack gap="2" mt="3" align="flex-start">
                <RetrySentimentButton projectId={feedback.project_id} />
                <Text textStyle="sm" color="fg.muted">
                  This retries every failed item in the project.
                </Text>
              </Stack>
            )}
          </Detail>
        </Stack>
      </GlassCard>
    </Stack>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <Heading as="h2" size="sm" mb="1.5">
        {label}
      </Heading>
      {children}
    </div>
  );
}

interface SavedTagsProps {
  feedback: FeedbackDetail;
  getTagPath: (tag: string) => string;
}

function SavedTags({ feedback, getTagPath }: SavedTagsProps) {
  const { mutate, isPending, variables } = useUpdateFeedback(
    feedback.id,
    'The tags were not changed',
  );
  return (
    <TagEditor
      tags={(isPending && variables.tags) || feedback.tags}
      getTagPath={getTagPath}
      isSaving={isPending}
      onChange={(tags) => mutate({ tags })}
    />
  );
}
