import { Alert, Box, Heading, Stack } from '@chakra-ui/react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FormBuilder, type UnfinishedForm } from '@/components/forms/FormBuilder';
import { BackToForms, FormHeader } from '@/components/forms/FormHeader';
import { FormPageState } from '@/components/forms/FormPageState';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { useCurrentProject } from '@/hooks/useCurrentProject';
import { useForm } from '@/hooks/useForms';
import { useNumericParam } from '@/hooks/useNumericParam';
import { useProject } from '@/hooks/useProjects';

/** Serves both /projects/:projectId/forms/new and /forms/:formId/edit. */
export default function FormBuilderPage() {
  const projectId = useNumericParam('projectId');
  const formId = useNumericParam('formId');
  const { pathname } = useLocation();
  return pathname.startsWith('/forms/') ? (
    <EditForm key={formId} formId={formId} />
  ) : (
    <NewForm key={projectId} projectId={projectId} />
  );
}

function NewForm({ projectId }: { projectId: number | null }) {
  const { data: project, error, isFetching, refetch } = useProject(projectId);
  return (
    <PageWrapper title="New form">
      {project ? (
        <Stack gap="8">
          <Box>
            <BackToForms projectId={project.id} />
            <Heading as="h1" size="3xl" mt="3">
              New form
            </Heading>
          </Box>
          <FormBuilder projectId={project.id} />
        </Stack>
      ) : (
        <FormPageState
          id={projectId}
          resource="project"
          error={error}
          isFetching={isFetching}
          onRetry={() => void refetch()}
        />
      )}
    </PageWrapper>
  );
}

/** Router state survives a reload and has no type, so check it before using it. */
function readUnfinished(state: unknown): UnfinishedForm | null {
  if (typeof state !== 'object' || state === null || !('unfinished' in state)) return null;
  const value = state.unfinished;
  if (typeof value !== 'object' || value === null) return null;
  if (!('unsavedFields' in value) || !Array.isArray(value.unsavedFields)) return null;
  if (!('reason' in value) || typeof value.reason !== 'string') return null;
  return { unsavedFields: value.unsavedFields, reason: value.reason };
}

function EditForm({ formId }: { formId: number | null }) {
  const navigate = useNavigate();
  const { pathname, state } = useLocation();
  const unfinished = readUnfinished(state);
  const query = useForm(formId, { alwaysRefetch: true });
  // Editing an old copy could undo changes made in another tab, so wait for a fresh one.
  const form = query.isFetchedAfterMount ? query.data : undefined;
  useCurrentProject(form?.project_id);

  return (
    <PageWrapper title={form ? `Edit ${form.title}` : 'Edit form'}>
      <Stack gap="8">
        {form && <FormHeader form={form} current="edit" />}
        {unfinished && (
          <Alert.Root status="warning" borderRadius="xl">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>Your form was created, but it is not finished</Alert.Title>
              <Alert.Description>
                The wording or order of your questions could not be saved. {unfinished.reason}{' '}
                {unfinished.unsavedFields.length > 0
                  ? 'Your version is below. Save it to finish, and there is no need to create the form again.'
                  : 'Please check the questions below. There is no need to create the form again.'}
              </Alert.Description>
            </Alert.Content>
          </Alert.Root>
        )}
        {form ? (
          <FormBuilder
            projectId={form.project_id}
            form={form}
            unsavedFields={unfinished?.unsavedFields}
            onSaved={() => {
              if (unfinished) void navigate(pathname, { replace: true, state: null });
            }}
          />
        ) : (
          <FormPageState
            id={formId}
            resource="form"
            error={query.error}
            isFetching={query.isFetching}
            onRetry={() => void query.refetch()}
          />
        )}
      </Stack>
    </PageWrapper>
  );
}
