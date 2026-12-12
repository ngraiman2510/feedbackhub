import { Center, Flex, Text } from '@chakra-ui/react';
import { DoorClosed } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { FormRenderer } from '@/components/forms/FormRenderer';
import { ThankYou } from '@/components/forms/ThankYou';
import { Logo } from '@/components/layout/Logo';
import { MeshBackground } from '@/components/layout/MeshBackground';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { GlassCard } from '@/components/ui/GlassCard';
import { LoadingState } from '@/components/ui/LoadingState';
import { usePublicForm, useSubmitPublicForm } from '@/hooks/useForms';
import { getErrorCode } from '@/services/api';
import type { PublicForm } from '@/types/form';

export default function PublicFormPage() {
  const { slug = '' } = useParams();
  const { data: form, error, isPending, isFetching, refetch } = usePublicForm(slug);

  const renderContent = () => {
    if (form) return <FormContent key={slug} slug={slug} form={form} />;
    if (isPending) return <LoadingState label="Opening the form" />;
    // Missing and turned-off forms look the same, so this does not reveal which ones exist.
    if (getErrorCode(error) === 'NOT_FOUND') {
      return (
        <Center flex="1" p="6">
          <EmptyState
            icon={<DoorClosed />}
            title="This form isn't open"
            description="It may have closed, or the link may be incomplete. If someone sent it to you, ask them for a new link."
          />
        </Center>
      );
    }
    return (
      <ErrorState
        title="The form could not be opened"
        error={error}
        onRetry={() => void refetch()}
        isRetrying={isFetching}
      />
    );
  };

  return (
    <PageWrapper title={form?.title ?? 'Form'} display="flex" flexDirection="column">
      <MeshBackground />
      {renderContent()}
    </PageWrapper>
  );
}

function FormContent({ slug, form }: { slug: string; form: PublicForm }) {
  const { mutateAsync: submit } = useSubmitPublicForm(slug);
  const [isSent, setIsSent] = useState(false);

  return (
    <Flex
      direction="column"
      flex="1"
      w="full"
      maxW="2xl"
      mx="auto"
      gap="6"
      px={{ base: '3', md: '8' }}
      py={{ base: '3', md: '12' }}
    >
      <GlassCard interactive={false} p={{ base: '5', md: '10' }}>
        {isSent ? (
          <ThankYou
            projectName={form.project_name}
            purpose={form.purpose}
            onStartAgain={() => setIsSent(false)}
          />
        ) : (
          <FormRenderer
            form={form}
            onSubmit={async (submission) => {
              await submit(submission);
              setIsSent(true);
            }}
          />
        )}
      </GlassCard>
      <Flex as="footer" justify="center" align="center" gap="2" wrap="wrap" pb="4">
        <Text textStyle="sm" color="fg.muted">
          Feedback collected with
        </Text>
        <Logo />
      </Flex>
    </Flex>
  );
}
