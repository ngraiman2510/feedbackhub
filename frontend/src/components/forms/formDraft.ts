import type { FieldType, FormPurpose } from '@/types';
import type { FieldInput, Form, FormField } from '@/types/form';
import { countCharacters } from './formOptions';

export const MAX_FIELDS = 50;
export const MAX_OPTIONS = 20;
const MIN_OPTIONS = 2;
const MAX_TITLE_LENGTH = 200;
const MAX_DESCRIPTION_LENGTH = 5000;
const MAX_LABEL_LENGTH = 255;
const MAX_OPTION_LENGTH = 100;

export interface DraftOption {
  key: number;
  value: string;
}

export interface DraftField {
  /** Identifies the field while editing: its id, or a negative number until it is saved. */
  key: number;
  id: number | null;
  label: string;
  field_type: FieldType;
  /** Kept while another type is selected, so switching back does not lose them. */
  options: DraftOption[];
  is_required: boolean;
  system_key: string | null;
}

export interface FormDraft {
  title: string;
  description: string;
  fields: DraftField[];
}

export interface FieldErrors {
  label?: string;
  options?: string;
  /** Anything that is not about the label or the options. */
  other?: string;
}

export interface DraftErrors {
  title?: string;
  description?: string;
  /** About the list as a whole, such as a survey without questions. */
  fieldList?: string;
  fields: Record<number, FieldErrors>;
}

/** The label and place of a saved field, for changes that still have to be saved. */
export interface UnsavedField {
  id: number;
  label: string;
}

let lastKey = 0;
const newKey = (): number => --lastKey;

export const createOption = (value = ''): DraftOption => ({ key: newKey(), value });

export function createField(fieldType: FieldType = 'short_text'): DraftField {
  return {
    key: newKey(),
    id: null,
    label: '',
    field_type: fieldType,
    options: fieldType === 'multiple_choice' ? [createOption(), createOption()] : [],
    is_required: false,
    system_key: null,
  };
}

type SystemField = Pick<DraftField, 'label' | 'field_type'> & { key: string; options?: string[] };

/** The same fields, labels, and order that the server adds when a form is created. */
const SYSTEM_FIELDS: Record<FormPurpose, SystemField[]> = {
  feedback: [
    { key: 'title', label: 'Title', field_type: 'short_text' },
    { key: 'description', label: 'Description', field_type: 'long_text' },
    {
      key: 'category',
      label: 'Category',
      field_type: 'multiple_choice',
      options: ['feature', 'bug', 'improvement'],
    },
  ],
  review: [
    { key: 'rating', label: 'Rating', field_type: 'rating' },
    { key: 'comment', label: 'Comment', field_type: 'long_text' },
  ],
  survey: [],
};

export function createSystemFields(purpose: FormPurpose): DraftField[] {
  return SYSTEM_FIELDS[purpose].map(({ key, label, field_type, options = [] }) => ({
    key: newKey(),
    id: null,
    label,
    field_type,
    options: options.map(createOption),
    is_required: true,
    system_key: key,
  }));
}

function toDraftField(field: FormField): DraftField {
  return {
    key: field.id,
    id: field.id,
    label: field.label,
    field_type: field.field_type,
    options: (field.options ?? []).map(createOption),
    is_required: field.is_required,
    system_key: field.system_key,
  };
}

export function toDraft(form: Form): FormDraft {
  return {
    title: form.title,
    description: form.description ?? '',
    fields: form.fields.map(toDraftField),
  };
}

/** Puts labels and an order that were not saved yet back into a draft. */
export function applyUnsavedFields(draft: FormDraft, unsaved: UnsavedField[]): FormDraft {
  const byId = new Map(draft.fields.map((field) => [field.id, field]));
  const reordered = unsaved.flatMap(({ id, label }) => {
    const field = byId.get(id);
    byId.delete(id);
    return field ? [{ ...field, label }] : [];
  });
  return { ...draft, fields: [...reordered, ...byId.values()] };
}

/** What the server receives for a field: trimmed, without blank options. */
export function toFieldInput(field: DraftField): FieldInput {
  const input: FieldInput = {
    label: field.label.trim(),
    field_type: field.field_type,
    is_required: field.is_required,
  };
  if (field.id !== null) input.id = field.id;
  if (field.field_type === 'multiple_choice') {
    input.options = field.options.map((option) => option.value.trim()).filter(Boolean);
  }
  return input;
}

const serializeFields = (fields: DraftField[]): string =>
  JSON.stringify(fields.map((field) => [toFieldInput(field), field.system_key]));

/** Which parts of a draft differ from the saved version, ignoring spaces at the ends. */
export function findChanges(draft: FormDraft, saved: FormDraft) {
  return {
    title: draft.title.trim() !== saved.title.trim(),
    description: draft.description.trim() !== saved.description.trim(),
    fields: serializeFields(draft.fields) !== serializeFields(saved.fields),
  };
}

/**
 * Creating a form returns the purpose's own fields first and the extras after them. This gives
 * every drafted field its new id. Returns null if the two lists do not match up.
 */
export function matchCreatedFields(drafted: DraftField[], created: FormField[]): DraftField[] | null {
  const extras = created.filter((field) => field.system_key === null);
  const matched = drafted.map((field) => {
    const saved =
      field.system_key === null
        ? extras.shift()
        : created.find((candidate) => candidate.system_key === field.system_key);
    return saved ? { ...toDraftField(saved), label: field.label.trim() } : null;
  });
  const complete = matched.filter((field) => field !== null);
  return complete.length === created.length && complete.length === drafted.length ? complete : null;
}

/** True if the labels or the order differ from what the server saved. */
export const needsFollowUp = (wanted: DraftField[], created: FormField[]): boolean =>
  wanted.some(
    (field, index) => field.id !== created[index].id || field.label !== created[index].label,
  );

function checkOptions(field: DraftField): string | undefined {
  const options = toFieldInput(field).options ?? [];
  if (options.length < MIN_OPTIONS) return `Add at least ${MIN_OPTIONS} options.`;
  if (options.length > MAX_OPTIONS) return `Use at most ${MAX_OPTIONS} options.`;
  if (new Set(options).size !== options.length) return 'Each option must be different.';
  const tooLong = options.find((option) => countCharacters(option) > MAX_OPTION_LENGTH);
  if (tooLong) return `Keep each option to ${MAX_OPTION_LENGTH} characters or fewer.`;
  return undefined;
}

function checkField(field: DraftField): FieldErrors {
  const errors: FieldErrors = {};
  const label = field.label.trim();
  if (!label) errors.label = 'Write the question.';
  else if (countCharacters(label) > MAX_LABEL_LENGTH) {
    errors.label = `Keep the question to ${MAX_LABEL_LENGTH} characters or fewer.`;
  }
  if (field.field_type === 'multiple_choice' && field.system_key === null) {
    const options = checkOptions(field);
    if (options) errors.options = options;
  }
  return errors;
}

export const hasErrors = (errors: DraftErrors): boolean =>
  Boolean(errors.title || errors.description || errors.fieldList) ||
  Object.values(errors.fields).some((field) => field.label || field.options || field.other);

export function validateDraft(draft: FormDraft): DraftErrors {
  const errors: DraftErrors = { fields: {} };
  const title = draft.title.trim();
  if (!title) errors.title = 'Give the form a title.';
  else if (countCharacters(title) > MAX_TITLE_LENGTH) {
    errors.title = `Keep the title to ${MAX_TITLE_LENGTH} characters or fewer.`;
  }
  if (countCharacters(draft.description.trim()) > MAX_DESCRIPTION_LENGTH) {
    errors.description = `Keep the introduction to ${MAX_DESCRIPTION_LENGTH.toLocaleString()} characters or fewer.`;
  }
  if (draft.fields.length === 0) errors.fieldList = 'Add at least one question.';
  if (draft.fields.length > MAX_FIELDS) {
    errors.fieldList = `A form can have up to ${MAX_FIELDS} questions.`;
  }
  for (const field of draft.fields) errors.fields[field.key] = checkField(field);
  return errors;
}

/**
 * Places the server's validation messages beside what they are about. `sentFields` is the list
 * that was sent, because the server refers to fields by their place in it.
 */
export function placeServerErrors(
  messages: Record<string, string>,
  sentFields: DraftField[],
): DraftErrors {
  const errors: DraftErrors = { fields: {} };
  for (const [path, message] of Object.entries(messages)) {
    const [root, index, part] = path.split('.');
    const field = root === 'fields' && index ? sentFields[Number(index)] : undefined;
    if (field) {
      const slot = part === 'label' || part === 'options' ? part : 'other';
      errors.fields[field.key] = { ...errors.fields[field.key], [slot]: message };
    } else if (root === 'title' || root === 'description') {
      errors[root] = message;
    } else if (root === 'fields') {
      errors.fieldList = message;
    }
  }
  return errors;
}
