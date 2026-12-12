import { Box, Flex, Heading, Stack, Text } from '@chakra-ui/react';
import { ClipboardPen, Plus } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { DeleteFormDialog } from '@/components/forms/DeleteFormDialog';
import { FormCard } from '@/components/forms/FormCard';
import { FormPageState } from '@/components/forms/FormPageState';
import { usePageParam } from '@/components/forms/usePageParam';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { AnimatedList } from '@/components/ui/AnimatedList';
import { EmptyState } from '@/components/ui/EmptyState';
import { GradientButton } from '@/components/ui/GradientButton';
import { Pagination } from '@/components/ui/Pagination';
import { FORMS_PAGE_SIZE, useForms } from '@/hooks/useForms';
import { useNumericParam } from '@/hooks/useNumericParam';
import type { FormListItem } from '@/types/form';

export default function FormsPage() {
  const projectId = useNumericParam('projectId');
  const [page, setPage] = usePageParam();
  const { data, error, isFetching, isPlaceholderData, refetch } = useForms(projectId, page);
  const [formToDelete, setFormToDelete] = useState<FormListItem | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const handleDeleted = () => {
    setFormToDelete(null);
    // The button that opened the dialog is gone, so give keyboard focus a place to land.
    setTimeout(() => headingRef.current?.focus(), 0);
  };

  const renderContent = () => {
    if (!data) {
      return (
        <FormPageState
          id={projectId}
          resource="project"
          error={error}
          isFetching={isFetching}
          onRetry={() => void refetch()}
        />
      );
    }
    if (data.total === 0) {
      return (
        <EmptyState
          icon={<ClipboardPen />}
          title="Create your first form"
          description="Ask for feedback, collect reviews, or run a short survey. You get a link and a QR code to share, and customers don’t need an account."
          action={<NewFormLink projectId={projectId} />}
        />
      );
    }
    // The last form on the final page was deleted, or the address has a page that never existed.
    if (data.items.length === 0 && !isPlaceholderData) {
      return <Navigate to={`?page=${Math.ceil(data.total / FORMS_PAGE_SIZE)}`} replace />;
    }
    return (
      <Stack gap="8">
        <AnimatedList
          display="grid"
          gridTemplateColumns={{
            base: 'minmax(0, 1fr)',
            lg: 'repeat(2, minmax(0, 1fr))',
            '2xl': 'repeat(3, minmax(0, 1fr))',
          }}
          gap="5"
          aria-busy={isPlaceholderData}
        >
          {data.items.map((form) => (
            <FormCard key={form.id} form={form} onDelete={() => setFormToDelete(form)} />
          ))}
        </AnimatedList>
        <Pagination page={page} pageSize={FORMS_PAGE_SIZE} total={data.total} onPageChange={setPage} />
      </Stack>
    );
  };

  return (
    <PageWrapper title="Forms" display="flex" flexDirection="column" gap="8">
      <Flex justify="space-between" align="center" wrap="wrap" gap="4">
        <Box>
          <Heading as="h1" size="3xl" ref={headingRef} tabIndex={-1} outline="none">
            Forms
          </Heading>
          <Text color="fg.muted" mt="1">
            Ask your customers, then share by link or QR code.
          </Text>
        </Box>
        {Boolean(data?.total) && <NewFormLink projectId={projectId} />}
      </Flex>
      {renderContent()}
      <DeleteFormDialog
        form={formToDelete}
        onClose={() => setFormToDelete(null)}
        onDeleted={handleDeleted}
      />
    </PageWrapper>
  );
}

function NewFormLink({ projectId }: { projectId: number | null }) {
  return (
    <GradientButton asChild>
      <Link to={`/projects/${projectId}/forms/new`}>
        <Plus aria-hidden />
        New form
      </Link>
    </GradientButton>
  );
}
