import { Button, Flex, Stack, Text } from '@chakra-ui/react';
import { Inbox, RotateCw, Share2 } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { FormHeader } from '@/components/forms/FormHeader';
import { pluralize } from '@/components/forms/formOptions';
import { FormPageState } from '@/components/forms/FormPageState';
import { ResponseList } from '@/components/forms/ResponseList';
import { usePageParam } from '@/components/forms/usePageParam';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { GradientButton } from '@/components/ui/GradientButton';
import { LoadingState } from '@/components/ui/LoadingState';
import { Pagination } from '@/components/ui/Pagination';
import { useCurrentProject } from '@/hooks/useCurrentProject';
import { RESPONSES_PAGE_SIZE, useForm, useFormResponses } from '@/hooks/useForms';
import { useNumericParam } from '@/hooks/useNumericParam';
import type { Form } from '@/types/form';

export default function FormResponsesPage() {
  const formId = useNumericParam('formId');
  const { data: form, error, isFetching, refetch } = useForm(formId);
  useCurrentProject(form?.project_id);

  return (
    <PageWrapper title={form ? `Responses to ${form.title}` : 'Responses'}>
      {form ? (
        <Stack gap="8">
          <FormHeader form={form} current="responses" />
          <Responses form={form} />
        </Stack>
      ) : (
        <FormPageState
          id={formId}
          resource="form"
          error={error}
          isFetching={isFetching}
          onRetry={() => void refetch()}
        />
      )}
    </PageWrapper>
  );
}

function Responses({ form }: { form: Form }) {
  const [page, setPage] = usePageParam();
  // Separate from isFetching, so the automatic checks for sentiment don't disturb the button.
  const [isRefreshing, setIsRefreshing] = useState(false);
  const { data, error, isPending, isPlaceholderData, isFetching, refetch } = useFormResponses(
    form.id,
    page,
  );

  const refresh = async () => {
    setIsRefreshing(true);
    await refetch();
    setIsRefreshing(false);
  };

  if (isPending) return <LoadingState label="Loading responses" />;
  if (!data) {
    return (
      <ErrorState
        title="The responses could not be loaded"
        error={error}
        onRetry={() => void refetch()}
        isRetrying={isFetching}
      />
    );
  }
  if (data.total === 0) {
    return (
      <EmptyState
        icon={<Inbox />}
        title="No responses yet"
        description="Share the form’s link or QR code, and responses will appear here."
        action={
          <GradientButton asChild>
            <Link to={`/forms/${form.id}/share`}>
              <Share2 aria-hidden />
              Share this form
            </Link>
          </GradientButton>
        }
      />
    );
  }
  if (data.items.length === 0 && !isPlaceholderData) {
    return <Navigate to={`?page=${Math.ceil(data.total / RESPONSES_PAGE_SIZE)}`} replace />;
  }
  return (
    <Stack gap="5" aria-busy={isPlaceholderData}>
      <Flex align="center" justify="space-between" gap="3" wrap="wrap">
        <Text color="fg.muted">{pluralize(data.total, 'response')}, newest first</Text>
        <Button
          variant="outline"
          size="sm"
          loading={isRefreshing}
          loadingText="Refreshing"
          onClick={() => void refresh()}
        >
          <RotateCw aria-hidden />
          Refresh
        </Button>
      </Flex>
      <ResponseList responses={data.items} fields={form.fields} />
      <Pagination
        page={page}
        pageSize={RESPONSES_PAGE_SIZE}
        total={data.total}
        onPageChange={setPage}
      />
    </Stack>
  );
}
