import type { Page } from '@/types';
import type {
  Form,
  FormCreate,
  FormListItem,
  FormResponse,
  FormSubmission,
  FormUpdate,
  PublicForm,
  QrFormat,
} from '@/types/form';
import api from './api';

export async function listForms(
  projectId: number,
  page: number,
  pageSize: number,
): Promise<Page<FormListItem>> {
  const { data } = await api.get<Page<FormListItem>>(`/projects/${projectId}/forms`, {
    params: { page, page_size: pageSize },
  });
  return data;
}

export async function createForm(projectId: number, body: FormCreate): Promise<Form> {
  const { data } = await api.post<Form>(`/projects/${projectId}/forms`, body);
  return data;
}

export async function getForm(formId: number): Promise<Form> {
  const { data } = await api.get<Form>(`/forms/${formId}`);
  return data;
}

export async function updateForm(formId: number, body: FormUpdate): Promise<Form> {
  const { data } = await api.put<Form>(`/forms/${formId}`, body);
  return data;
}

export async function deleteForm(formId: number): Promise<void> {
  await api.delete(`/forms/${formId}`);
}

/** Needs the access token, so a plain image address or download link would not work. */
export async function getFormQr(formId: number, format: QrFormat): Promise<Blob> {
  const { data } = await api.get<Blob>(`/forms/${formId}/qr`, {
    params: { format },
    responseType: 'blob',
  });
  return data;
}

export async function listFormResponses(
  formId: number,
  page: number,
  pageSize: number,
): Promise<Page<FormResponse>> {
  const { data } = await api.get<Page<FormResponse>>(`/forms/${formId}/responses`, {
    params: { page, page_size: pageSize },
  });
  return data;
}

export async function getPublicForm(slug: string): Promise<PublicForm> {
  const { data } = await api.get<PublicForm>(`/public/forms/${encodeURIComponent(slug)}`);
  return data;
}

export async function submitPublicForm(slug: string, body: FormSubmission): Promise<void> {
  await api.post(`/public/forms/${encodeURIComponent(slug)}/responses`, body);
}
