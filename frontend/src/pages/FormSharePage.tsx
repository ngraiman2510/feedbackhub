import { Alert, Button, Heading, Stack, Text } from '@chakra-ui/react';
import { ExternalLink } from 'lucide-react';
import { CopyLinkField } from '@/components/forms/CopyLinkField';
import { FormHeader } from '@/components/forms/FormHeader';
import { FormPageState } from '@/components/forms/FormPageState';
import { QRCodeCard } from '@/components/forms/QRCodeCard';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { GlassCard } from '@/components/ui/GlassCard';
import { useCurrentProject } from '@/hooks/useCurrentProject';
import { useForm, useUpdateForm } from '@/hooks/useForms';
import { useNumericParam } from '@/hooks/useNumericParam';
import { toaster } from '@/lib/toaster';
import { getErrorMessage } from '@/services/api';
import type { Form } from '@/types/form';

export default function FormSharePage() {
  const formId = useNumericParam('formId');
  const { data: form, error, isFetching, refetch } = useForm(formId);
  useCurrentProject(form?.project_id);

  return (
    <PageWrapper title={form ? `Share ${form.title}` : 'Share form'}>
      {form ? (
        <Stack gap="8">
          <FormHeader form={form} current="share" />
          {!form.is_active && <TurnedOffNotice form={form} />}
          <GlassCard interactive={false} p={{ base: '5', md: '8' }}>
            <Stack gap="4">
              <Heading as="h2" size="xl">
                Link
              </Heading>
              <Text color="fg.muted">
                Anyone with this link can fill in the form. They don’t need an account.
              </Text>
              <CopyLinkField label="Public link" url={form.public_url} />
              <Button asChild variant="outline" alignSelf="flex-start">
                <a href={form.public_url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink aria-hidden />
                  Open the form in a new tab
                </a>
              </Button>
            </Stack>
          </GlassCard>
          <QRCodeCard form={form} />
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

function TurnedOffNotice({ form }: { form: Form }) {
  const updateForm = useUpdateForm();

  const turnOn = () => {
    updateForm.mutate(
      { formId: form.id, changes: { is_active: true } },
      {
        onError: (error) => {
          toaster.error({
            title: 'The form was not turned on',
            description: getErrorMessage(error),
          });
        },
      },
    );
  };

  return (
    <Alert.Root status="warning" borderRadius="xl" flexWrap="wrap" alignItems="center">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>This form is turned off</Alert.Title>
        <Alert.Description>
          People who use the link or QR code see a message that the form isn’t open.
        </Alert.Description>
      </Alert.Content>
      <Button size="sm" loading={updateForm.isPending} loadingText="Turning on" onClick={turnOn}>
        Turn on
      </Button>
    </Alert.Root>
  );
}
