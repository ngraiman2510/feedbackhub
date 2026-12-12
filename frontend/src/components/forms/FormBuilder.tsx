import { Alert, Box, Button, chakra, Flex, Heading, Input, Stack, Text, Textarea } from '@chakra-ui/react';
import { Plus, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatedList } from '@/components/ui/AnimatedList';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { FormField } from '@/components/ui/FormField';
import { GradientButton } from '@/components/ui/GradientButton';
import { useCreateForm, useUpdateForm } from '@/hooks/useForms';
import { useProject } from '@/hooks/useProjects';
import { toaster } from '@/lib/toaster';
import { getErrorCode, getErrorMessage, getFieldErrors } from '@/services/api';
import type { FormPurpose } from '@/types';
import type { Form, FormUpdate } from '@/types/form';
import { describeSaveError, type SaveError } from './describeSaveError';
import { fieldControlId, FieldEditor, type MoveDirection } from './FieldEditor';
import {
  applyUnsavedFields,
  createField,
  createSystemFields,
  findChanges,
  hasErrors,
  matchCreatedFields,
  MAX_FIELDS,
  needsFollowUp,
  placeServerErrors,
  toDraft,
  toFieldInput,
  validateDraft,
  type DraftErrors,
  type DraftField,
  type FormDraft,
  type UnsavedField,
} from './formDraft';
import { PURPOSES } from './formOptions';
import { FormPreview } from './FormPreview';
import { PurposePicker } from './PurposePicker';
import { useLeaveWarning } from './useLeaveWarning';

/** Passed to the edit page when a form was created but its labels or order were not saved. */
export interface UnfinishedForm {
  unsavedFields: UnsavedField[];
  reason: string;
}

interface FormBuilderProps {
  projectId: number;
  /** The form to edit. Leave it out to create one. */
  form?: Form;
  unsavedFields?: UnsavedField[];
  /** Called after changes to an existing form are saved. */
  onSaved?: () => void;
}

const TITLE_ID = 'form-title';
const DESCRIPTION_ID = 'form-description';
const ADD_ID = 'add-question';
const UNDO_ID = 'undo-remove';
const SAVE_ID = 'save-form';
const ERROR_ID = 'save-error';

const EMPTY_DRAFT: FormDraft = { title: '', description: '', fields: [] };
const NO_ERRORS: DraftErrors = { fields: {} };

export function FormBuilder({ projectId, form, unsavedFields, onSaved }: FormBuilderProps) {
  const navigate = useNavigate();
  const { data: project } = useProject(projectId);
  const createForm = useCreateForm(projectId);
  const updateForm = useUpdateForm();

  const [purpose, setPurpose] = useState<FormPurpose | null>(form?.purpose ?? null);
  const [isChoosing, setIsChoosing] = useState(form === undefined);
  const [saved, setSaved] = useState<FormDraft>(() => (form ? toDraft(form) : EMPTY_DRAFT));
  const [draft, setDraft] = useState<FormDraft>(() =>
    unsavedFields ? applyUnsavedFields(saved, unsavedFields) : saved,
  );
  const [errors, setErrors] = useState<DraftErrors>(NO_ERRORS);
  const [saveError, setSaveError] = useState<SaveError | null>(null);
  const [removed, setRemoved] = useState<{ field: DraftField; index: number } | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [view, setView] = useState<'edit' | 'preview'>('edit');
  const [focusTarget, setFocusTarget] = useState<{ id: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const isMountedRef = useRef(false);

  const changes = findChanges(draft, saved);
  const isDirty = changes.title || changes.description || changes.fields;
  const leaveWarning = useLeaveWarning(isDirty);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Runs after the change is on the page, so new and moved controls can take focus.
  useEffect(() => {
    if (focusTarget) document.getElementById(focusTarget.id)?.focus();
  }, [focusTarget]);

  const focus = (id: string) => setFocusTarget({ id });

  // --- Editing ------------------------------------------------------------------------------

  const choosePurpose = (next: FormPurpose) => {
    if (next !== purpose) {
      const systemFields = createSystemFields(next);
      const extras = draft.fields.filter((field) => field.system_key === null);
      setDraft({ ...draft, fields: [...systemFields, ...extras] });
      // The purpose's own fields are the starting point, not a change worth warning about.
      setSaved({ ...EMPTY_DRAFT, fields: systemFields });
      setErrors(NO_ERRORS);
      setRemoved(null);
    }
    setPurpose(next);
    setIsChoosing(false);
    focus(TITLE_ID);
  };

  const changeField = (key: number, change: Partial<DraftField>) => {
    setDraft((current) => ({
      ...current,
      fields: current.fields.map((field) => (field.key === key ? { ...field, ...change } : field)),
    }));
    setErrors((current) => ({ ...current, fields: { ...current.fields, [key]: {} } }));
  };

  const addField = () => {
    const field = createField();
    setDraft({ ...draft, fields: [...draft.fields, field] });
    setErrors({ ...errors, fieldList: undefined });
    setRemoved(null);
    focus(fieldControlId(field.key, 'label'));
  };

  const moveField = (index: number, direction: MoveDirection) => {
    const target = direction === 'up' ? index - 1 : index + 1;
    const field = draft.fields[index];
    const fields = draft.fields.toSpliced(index, 1).toSpliced(target, 0, field);
    setDraft({ ...draft, fields });
    setAnnouncement(
      `${field.label.trim() || 'The question'} is now number ${target + 1} of ${fields.length}.`,
    );
    // Moving an element in the page can drop its focus, so put it back on the same button.
    focus(fieldControlId(field.key, direction));
  };

  const removeField = (index: number) => {
    setRemoved({ field: draft.fields[index], index });
    setDraft({ ...draft, fields: draft.fields.toSpliced(index, 1) });
    focus(UNDO_ID);
  };

  const undoRemove = () => {
    if (!removed) return;
    const { field, index } = removed;
    setDraft({ ...draft, fields: draft.fields.toSpliced(index, 0, field) });
    setRemoved(null);
    focus(fieldControlId(field.key, 'label'));
  };

  // --- Saving -------------------------------------------------------------------------------

  /** Shows errors beside their fields and moves to the first one. */
  const showErrors = (found: DraftErrors): boolean => {
    setErrors(found);
    if (!hasErrors(found)) return false;
    const field = draft.fields.find(({ key }) => {
      const { label, options, other } = found.fields[key] ?? {};
      return label || options || other;
    });
    setView('edit');
    if (found.title) focus(TITLE_ID);
    else if (found.description) focus(DESCRIPTION_ID);
    else if (field) focus(fieldControlId(field.key, 'label'));
    else focus(ADD_ID);
    return true;
  };

  const showSaveError = (error: unknown, sentFields: DraftField[]) => {
    // Together with the focus below, because disabled controls can't take focus.
    setIsSaving(false);
    const found = placeServerErrors(getFieldErrors(error), sentFields);
    if (showErrors(found)) return;
    if (getErrorCode(error) === 'FIELD_HAS_ANSWERS') {
      const savedFields = new Map(saved.fields.map((field) => [field.key, field]));
      // The message quotes the saved label of the question whose type was changed.
      const message = getErrorMessage(error);
      for (const field of sentFields) {
        const before = savedFields.get(field.key);
        if (before && before.field_type !== field.field_type && message.includes(`"${before.label}"`)) {
          found.fields[field.key] = {
            other: 'This question already has answers, so it has to keep its answer type.',
          };
        }
      }
      setErrors(found);
    }
    setSaveError(describeSaveError(error, form === undefined));
    setView('edit');
    focus(ERROR_ID);
  };

  const create = async (chosenPurpose: FormPurpose) => {
    const extras = draft.fields.filter((field) => field.system_key === null);
    let created: Form;
    try {
      created = await createForm.mutateAsync({
        title: draft.title.trim(),
        description: draft.description.trim() || null,
        purpose: chosenPurpose,
        fields: extras.map(toFieldInput),
      });
    } catch (error) {
      showSaveError(error, extras);
      return;
    }

    // The server puts the purpose's own fields first, with its own labels. Save the rest of what
    // was set up here. The form exists from now on, so a failure must not lead to creating another.
    const wanted = matchCreatedFields(draft.fields, created.fields);
    let unfinished: UnfinishedForm | null = null;
    if (!wanted) {
      unfinished = { unsavedFields: [], reason: 'The questions came back in an unexpected order.' };
    } else if (needsFollowUp(wanted, created.fields)) {
      try {
        await updateForm.mutateAsync({
          formId: created.id,
          changes: { fields: wanted.map(toFieldInput) },
        });
      } catch (error) {
        const unsaved = wanted.map(({ key, label }) => ({ id: key, label }));
        unfinished = { unsavedFields: unsaved, reason: getErrorMessage(error) };
      }
    }

    // They may have chosen to leave in the meantime. Do not pull them back.
    if (!isMountedRef.current) return;
    if (unfinished) {
      void navigate(`/forms/${created.id}/edit`, { replace: true, state: { unfinished } });
      return;
    }
    toaster.success({ title: 'Form created', description: 'It is open for responses.' });
    void navigate(`/forms/${created.id}/share`, { replace: true });
  };

  const update = async (formId: number) => {
    const body: FormUpdate = {};
    if (changes.title) body.title = draft.title.trim();
    if (changes.description) body.description = draft.description.trim() || null;
    if (changes.fields) body.fields = draft.fields.map(toFieldInput);
    try {
      const updated = toDraft(await updateForm.mutateAsync({ formId, changes: body }));
      setIsSaving(false);
      setSaved(updated);
      setDraft(updated);
      setRemoved(null);
      toaster.success({ title: 'Changes saved' });
      onSaved?.();
      focus(SAVE_ID);
    } catch (error) {
      showSaveError(error, draft.fields);
    }
  };

  const save = async () => {
    if (!purpose || isSaving) return;
    setSaveError(null);
    if (showErrors(validateDraft(draft))) return;
    setIsSaving(true);
    await (form ? update(form.id) : create(purpose));
  };

  // --- Page ---------------------------------------------------------------------------------

  const leaveDialog = (
    <ConfirmDialog
      open={leaveWarning.isAsking}
      title="Leave without saving?"
      description={
        form
          ? 'Your latest changes to this form have not been saved.'
          : 'This form has not been created yet, so what you set up here will be lost.'
      }
      confirmLabel="Leave without saving"
      cancelLabel="Keep editing"
      onConfirm={leaveWarning.leave}
      onClose={leaveWarning.stay}
    />
  );

  if (purpose === null || isChoosing) {
    return (
      <>
        <PurposePicker onChoose={choosePurpose} />
        {leaveDialog}
      </>
    );
  }

  const { label: purposeLabel, outcome, icon: PurposeIcon } = PURPOSES[purpose];

  return (
    <>
      <Flex
        role="group"
        aria-label="Switch between editing and the preview"
        hideFrom="lg"
        mb="5"
        p="1"
        bg="bg.muted"
        borderRadius="full"
      >
        {(['edit', 'preview'] as const).map((option) => (
          <Button
            key={option}
            type="button"
            flex="1"
            borderRadius="full"
            variant={view === option ? 'solid' : 'ghost'}
            aria-pressed={view === option}
            onClick={() => setView(option)}
          >
            {option === 'edit' ? 'Edit' : 'Preview'}
          </Button>
        ))}
      </Flex>

      <Box
        display="grid"
        gridTemplateColumns={{ base: 'minmax(0, 1fr)', lg: 'minmax(0, 1.25fr) minmax(0, 1fr)' }}
        gap="8"
        alignItems="start"
      >
        <chakra.fieldset
          // Editing while a save is running would be lost when the saved version comes back.
          disabled={isSaving}
          aria-label="Form editor"
          minW="0"
          display={{ base: view === 'edit' ? 'block' : 'none', lg: 'block' }}
        >
          <Stack gap="8">
            {saveError && (
              <Alert.Root id={ERROR_ID} status="error" tabIndex={-1} borderRadius="xl">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Title>{saveError.title}</Alert.Title>
                  <Alert.Description>{saveError.message}</Alert.Description>
                </Alert.Content>
              </Alert.Root>
            )}

            <Stack gap="5">
              <Flex gap="3" align="center" wrap="wrap" color="fg.muted" textStyle="sm">
                <PurposeIcon size={18} aria-hidden />
                <Text flex="1" minW="48">
                  <Box as="span" fontWeight="semibold" color="fg">
                    {purposeLabel} form.
                  </Box>{' '}
                  {outcome}
                  {form && ' The purpose can’t change after a form is created.'}
                </Text>
                {!form && (
                  <Button type="button" size="sm" variant="outline" onClick={() => setIsChoosing(true)}>
                    Change purpose
                  </Button>
                )}
              </Flex>
              <FormField id={TITLE_ID} label="Form title" required error={errors.title}>
                <Input
                  size="lg"
                  value={draft.title}
                  onChange={(event) => {
                    setDraft({ ...draft, title: event.target.value });
                    setErrors({ ...errors, title: undefined });
                  }}
                />
              </FormField>
              <FormField
                id={DESCRIPTION_ID}
                label="Introduction"
                hint="Optional. Tell people why you are asking."
                error={errors.description}
              >
                <Textarea
                  size="lg"
                  rows={3}
                  autoresize
                  maxH="72"
                  value={draft.description}
                  onChange={(event) => {
                    setDraft({ ...draft, description: event.target.value });
                    setErrors({ ...errors, description: undefined });
                  }}
                />
              </FormField>
            </Stack>

            <Stack as="section" aria-labelledby="questions-heading" gap="4">
              <Box>
                <Heading as="h2" id="questions-heading" size="lg">
                  Questions
                </Heading>
                {form && form.response_count > 0 && (
                  <Text textStyle="sm" color="fg.muted" mt="1">
                    This form has responses. If you remove a question, the answers it already has
                    stay on the Responses page.
                  </Text>
                )}
              </Box>

              {purpose === 'survey' && (
                <Text textStyle="sm" color="fg.muted">
                  To label sentiment, AI from OpenAI reads the answers to your text questions. The
                  optional name and email boxes on every form are never sent, but a question you add
                  yourself, such as “Your name”, would be. Ask for personal details only in an email
                  question, which is never sent.
                </Text>
              )}

              {draft.fields.length === 0 && (
                <Text
                  p="6"
                  textAlign="center"
                  color="fg.muted"
                  borderWidth="2px"
                  borderStyle="dashed"
                  borderRadius="2xl"
                >
                  No questions yet. Add the first one below.
                </Text>
              )}
              <AnimatedList>
                {draft.fields.map((field, index) => (
                  <FieldEditor
                    key={field.key}
                    field={field}
                    index={index}
                    total={draft.fields.length}
                    purpose={purpose}
                    errors={errors.fields[field.key]}
                    onChange={(change) => changeField(field.key, change)}
                    onMove={(direction) => moveField(index, direction)}
                    onRemove={() => removeField(index)}
                  />
                ))}
              </AnimatedList>

              <Box role="status" srOnly>
                {announcement}
              </Box>

              {removed && (
                <Flex align="center" gap="3" px="4" py="2" bg="bg.muted" borderRadius="xl">
                  <Text textStyle="sm" flex="1" minW="0" overflowWrap="anywhere">
                    Removed {removed.field.label.trim() ? `“${removed.field.label.trim()}”` : 'the question'}.
                  </Text>
                  <Button id={UNDO_ID} type="button" size="sm" variant="outline" onClick={undoRemove}>
                    <Undo2 aria-hidden />
                    Undo remove
                  </Button>
                </Flex>
              )}

              {errors.fieldList && (
                <Text role="alert" color="fg.error" textStyle="sm" fontWeight="medium">
                  {errors.fieldList}
                </Text>
              )}
              <Button
                id={ADD_ID}
                type="button"
                variant="outline"
                size="lg"
                borderStyle="dashed"
                borderColor="border.control"
                borderRadius="xl"
                disabled={draft.fields.length >= MAX_FIELDS}
                onClick={addField}
              >
                <Plus aria-hidden />
                {draft.fields.length >= MAX_FIELDS ? `${MAX_FIELDS} questions is the most` : 'Add question'}
              </Button>
            </Stack>
          </Stack>
        </chakra.fieldset>

        <Box
          minW="0"
          display={{ base: view === 'preview' ? 'block' : 'none', lg: 'block' }}
          position={{ lg: 'sticky' }}
          top="8"
          maxH={{ lg: 'calc(100dvh - 10rem)' }}
          overflowY={{ lg: 'auto' }}
        >
          <FormPreview
            draft={draft}
            purpose={purpose}
            projectName={project?.name ?? 'Your project'}
            projectLogoUrl={project?.logo_url ?? null}
          />
        </Box>
      </Box>

      <Flex
        position="sticky"
        bottom="4"
        zIndex="docked"
        mt="8"
        p="3"
        ps="5"
        gap="4"
        align="center"
        justify="space-between"
        bg="bg.panel"
        borderWidth="1px"
        borderRadius="full"
        boxShadow="lg"
      >
        <Text textStyle="sm" color="fg.muted">
          {isDirty ? 'You have unsaved changes.' : form ? 'Everything is saved.' : 'Not created yet.'}
        </Text>
        <GradientButton
          id={SAVE_ID}
          type="button"
          loading={isSaving}
          loadingText={form ? 'Saving' : 'Creating'}
          onClick={() => void save()}
        >
          {form ? 'Save changes' : 'Create form'}
        </GradientButton>
      </Flex>
      {leaveDialog}
    </>
  );
}
