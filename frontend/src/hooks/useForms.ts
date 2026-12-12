import {
  keepPreviousData,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { projectKeys } from '@/hooks/useProjects';
import { pendingSentimentInterval } from '@/hooks/useSentiment';
import {
  createForm,
  deleteForm,
  getForm,
  getFormQr,
  getPublicForm,
  listFormResponses,
  listForms,
  submitPublicForm,
  updateForm,
} from '@/services/formService';
import type { FormCreate, FormSubmission, FormUpdate } from '@/types/form';

export const FORMS_PAGE_SIZE = 20;
export const RESPONSES_PAGE_SIZE = 20;

export const formKeys = {
  lists: ['forms', 'list'] as const,
  list: (projectId: number | null, page: number) => ['forms', 'list', projectId, page] as const,
  detail: (formId: number | null) => ['forms', 'detail', formId] as const,
  responses: (formId: number | null, page: number) => ['forms', 'responses', formId, page] as const,
  qr: (formId: number) => ['forms', 'qr', formId] as const,
  publicForms: ['public-form'] as const,
  publicForm: (slug: string) => ['public-form', slug] as const,
};

/** Refreshes every place that shows a form. Resolves once the visible ones are up to date. */
async function refreshForms(queryClient: QueryClient): Promise<void> {
  void queryClient.invalidateQueries({ queryKey: formKeys.publicForms });
  void queryClient.invalidateQueries({ queryKey: projectKeys.publicPages });
  void queryClient.invalidateQueries({ queryKey: ['analytics'] });
  await queryClient.invalidateQueries({ queryKey: formKeys.lists });
}

/** A project's forms, newest first. Pass null, for example for a bad id, to request nothing. */
export function useForms(projectId: number | null, page: number) {
  return useQuery({
    queryKey: formKeys.list(projectId, page),
    queryFn: projectId === null ? skipToken : () => listForms(projectId, page, FORMS_PAGE_SIZE),
    placeholderData: keepPreviousData,
  });
}

export function useForm(formId: number | null, { alwaysRefetch = false } = {}) {
  return useQuery({
    queryKey: formKeys.detail(formId),
    queryFn: formId === null ? skipToken : () => getForm(formId),
    refetchOnMount: alwaysRefetch ? 'always' : true,
  });
}

export function useCreateForm(projectId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: FormCreate) => createForm(projectId, body),
    onSuccess: (form) => {
      queryClient.setQueryData(formKeys.detail(form.id), form);
      return refreshForms(queryClient);
    },
  });
}

export function useUpdateForm() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ formId, changes }: { formId: number; changes: FormUpdate }) =>
      updateForm(formId, changes),
    onSuccess: (form) => {
      queryClient.setQueryData(formKeys.detail(form.id), form);
      return refreshForms(queryClient);
    },
  });
}

export function useDeleteForm() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteForm,
    onSuccess: (_data, formId) => {
      queryClient.removeQueries({ queryKey: formKeys.detail(formId) });
      return refreshForms(queryClient);
    },
  });
}

/** The QR code as an SVG, which stays sharp at any size. */
export function useFormQr(formId: number) {
  return useQuery({
    queryKey: formKeys.qr(formId),
    queryFn: () => getFormQr(formId, 'svg'),
    // It only holds the form's address, which never changes.
    staleTime: Infinity,
  });
}

/** A page of responses, newest first. Checks again for a while if one is waiting for its sentiment. */
export function useFormResponses(formId: number | null, page: number) {
  return useQuery({
    queryKey: formKeys.responses(formId, page),
    queryFn:
      formId === null ? skipToken : () => listFormResponses(formId, page, RESPONSES_PAGE_SIZE),
    placeholderData: keepPreviousData,
    staleTime: 0,
    refetchInterval: pendingSentimentInterval,
  });
}

export function usePublicForm(slug: string) {
  return useQuery({
    queryKey: formKeys.publicForm(slug),
    queryFn: () => getPublicForm(slug),
    // The form should not change under someone who is filling it in.
    refetchOnReconnect: false,
  });
}

export function useSubmitPublicForm(slug: string) {
  return useMutation({
    mutationFn: (submission: FormSubmission) => submitPublicForm(slug, submission),
    // Without a connection, fail right away so the form can say so, instead of waiting.
    networkMode: 'always',
  });
}
