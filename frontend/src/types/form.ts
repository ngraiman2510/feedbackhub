import type { FieldType, FormPurpose, SentimentResult } from '@/types';

/** Ratings are whole numbers from 1 to 5. Every other answer is text. */
export type AnswerValue = string | number;

export interface FormField {
  id: number;
  label: string;
  field_type: FieldType;
  /** Only multiple_choice fields have options. */
  options: string[] | null;
  is_required: boolean;
  position: number;
  /** Set on the fields FeedbackHub adds for a purpose, such as `title` or `rating`. */
  system_key: string | null;
}

export interface FormListItem {
  id: number;
  project_id: number;
  title: string;
  description: string | null;
  slug: string;
  purpose: FormPurpose;
  is_active: boolean;
  public_url: string;
  response_count: number;
  created_at: string;
  updated_at: string | null;
}

export interface Form extends FormListItem {
  fields: FormField[];
}

/** An entry with an `id` updates that field. An entry without one is a new field. */
export interface FieldInput {
  id?: number;
  label: string;
  field_type: FieldType;
  options?: string[];
  is_required: boolean;
}

export interface FormCreate {
  title: string;
  description?: string | null;
  purpose: FormPurpose;
  /** Only the extra fields. The server adds the ones that belong to the purpose. */
  fields: FieldInput[];
}

/** Fields left out stay unchanged. `fields`, when sent, is the complete list in order. */
export interface FormUpdate {
  title?: string;
  description?: string | null;
  is_active?: boolean;
  fields?: FieldInput[];
}

export interface FormAnswer {
  field_id: number;
  label: string;
  field_type: FieldType;
  value: AnswerValue;
}

export interface FormResponse {
  id: number;
  submitter_name: string | null;
  submitter_email: string | null;
  submitted_at: string;
  sentiment: SentimentResult | null;
  answers: FormAnswer[];
}

export type QrFormat = 'png' | 'svg';

export type PublicFormField = Omit<FormField, 'position'>;

/** What customers see at /f/:slug, without logging in. */
export interface PublicForm {
  title: string;
  description: string | null;
  slug: string;
  purpose: FormPurpose;
  project_name: string;
  project_logo_url: string | null;
  fields: PublicFormField[];
}

export interface FormSubmission {
  submitter_name?: string;
  submitter_email?: string;
  /** A trap for bots. People never see it, so it stays empty. */
  website?: string;
  answers: { field_id: number; value: AnswerValue }[];
}
