import { Alert, Button, Flex, Stack, Switch, Text, Textarea } from '@chakra-ui/react';
import { useState, type SubmitEvent } from 'react';
import { AnimatedInput } from '@/components/ui/AnimatedInput';
import { FormField } from '@/components/ui/FormField';
import { GradientButton } from '@/components/ui/GradientButton';
import { getErrorCode, getErrorMessage, getFieldErrors } from '@/services/api';
import type { Project } from '@/types/project';

export interface ProjectFormValues {
  name: string;
  /** Empty while creating, because the server makes the slug from the name. */
  slug: string;
  description: string | null;
  logo_url: string | null;
  is_public: boolean;
}

interface ProjectFormProps {
  /** The project to edit. Leave out to create one. */
  project?: Project;
  submitLabel: string;
  /** Saves the values. If it throws, the form shows the error. */
  onSubmit: (values: ProjectFormValues) => Promise<Project>;
  onCancel?: () => void;
}

type FieldName = 'name' | 'slug' | 'description' | 'logo_url';
type FormErrors = Partial<Record<FieldName | 'form', string>>;

const NAME_MAX_LENGTH = 100;
const SLUG_MAX_LENGTH = 150;
const LOGO_URL_MAX_LENGTH = 2048;
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const toFields = (project?: Project) => ({
  name: project?.name ?? '',
  slug: project?.slug ?? '',
  description: project?.description ?? '',
  logo_url: project?.logo_url ?? '',
});

function isWebAddress(value: string): boolean {
  return /^https?:\/\//i.test(value) && URL.canParse(value);
}

function validate(values: ProjectFormValues, isEditing: boolean): FormErrors {
  const errors: FormErrors = {};
  if (!values.name) errors.name = 'Enter a name for the project.';
  if (isEditing && !SLUG_PATTERN.test(values.slug)) {
    errors.slug = 'Use lowercase letters, numbers, and single hyphens between them.';
  }
  if (values.logo_url && !isWebAddress(values.logo_url)) {
    errors.logo_url = 'Enter a full web address starting with http:// or https://.';
  }
  return errors;
}

function toFormErrors(error: unknown, isEditing: boolean): FormErrors {
  if (isEditing && getErrorCode(error) === 'CONFLICT') return { slug: getErrorMessage(error) };
  const { name, slug, description, logo_url } = getFieldErrors(error);
  const errors = { name, slug: isEditing ? slug : undefined, description, logo_url };
  return Object.values(errors).some(Boolean) ? errors : { form: getErrorMessage(error) };
}

export function ProjectForm({ project, submitLabel, onSubmit, onCancel }: ProjectFormProps) {
  const isEditing = project !== undefined;
  const [fields, setFields] = useState(() => toFields(project));
  const [isPublic, setIsPublic] = useState(project?.is_public ?? false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSaving, setIsSaving] = useState(false);

  const slug = fields.slug.trim().toLowerCase();

  const bind = (field: FieldName) => ({
    name: field,
    value: fields[field],
    onChange: (event: { target: { value: string } }) => {
      const { value } = event.target;
      setFields((current) => ({ ...current, [field]: value }));
      setErrors((current) => ({ ...current, [field]: undefined }));
    },
  });

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values: ProjectFormValues = {
      name: fields.name.trim(),
      slug,
      description: fields.description.trim() || null,
      logo_url: fields.logo_url.trim() || null,
      is_public: isPublic,
    };
    const found = validate(values, isEditing);
    setErrors(found);
    const firstInvalid = Object.keys(found)[0];
    if (firstInvalid) {
      form.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }
    setIsSaving(true);
    try {
      const saved = await onSubmit(values);
      // Show what was stored, such as a logo address the server tidied up.
      if (isEditing) {
        setFields(toFields(saved));
        setIsPublic(saved.is_public);
      }
    } catch (error) {
      setErrors(toFormErrors(error, isEditing));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={(event) => void handleSubmit(event)} noValidate>
      <Stack gap="5">
        {errors.form && (
          <Alert.Root status="error" role="alert">
            <Alert.Indicator />
            <Alert.Title>{errors.form}</Alert.Title>
          </Alert.Root>
        )}
        <AnimatedInput
          label="Name"
          required
          maxLength={NAME_MAX_LENGTH}
          autoComplete="off"
          placeholder="Acme Notes"
          error={errors.name}
          {...bind('name')}
        />
        {isEditing && (
          <div>
            <AnimatedInput
              label="Page address"
              required
              maxLength={SLUG_MAX_LENGTH}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              hint={`The last part of your public link: /p/${slug || '...'}`}
              error={errors.slug}
              {...bind('slug')}
            />
            <div aria-live="polite">
              {slug !== project.slug && (
                <Alert.Root status="warning" mt="3">
                  <Alert.Indicator />
                  <Alert.Content overflowWrap="anywhere">
                    <Alert.Title>Links you have already shared will stop working</Alert.Title>
                    <Alert.Description>
                      Anyone who opens /p/{project.slug} will see a page that says it isn't
                      available. Links to your forms keep working.
                    </Alert.Description>
                  </Alert.Content>
                </Alert.Root>
              )}
            </div>
          </div>
        )}
        <FormField
          label="Description"
          hint="Optional. Customers see this on your public page."
          error={errors.description}
        >
          <Textarea
            rows={3}
            autoresize
            maxH="60"
            borderRadius="xl"
            placeholder="What is it, and who is it for?"
            {...bind('description')}
          />
        </FormField>
        <AnimatedInput
          label="Logo address"
          type="url"
          maxLength={LOGO_URL_MAX_LENGTH}
          placeholder="https://example.com/logo.png"
          hint="Optional. A link to an image that is already online."
          error={errors.logo_url}
          {...bind('logo_url')}
        />
        <Switch.Root
          checked={isPublic}
          onCheckedChange={(details) => setIsPublic(details.checked)}
          colorPalette="brand"
          alignItems="flex-start"
          gap="3"
        >
          <Switch.HiddenInput />
          <Switch.Control mt="0.5">
            <Switch.Thumb />
          </Switch.Control>
          <Switch.Label lineHeight="moderate">
            Public page
            <Text as="span" display="block" fontWeight="normal" color="fg.muted">
              Anyone with the link can see your description, forms, and approved reviews. Your forms
              work by direct link either way.
            </Text>
          </Switch.Label>
        </Switch.Root>
        <Flex justify="flex-end" wrap="wrap" gap="3">
          {onCancel && (
            <Button
              type="button"
              variant="ghost"
              size="lg"
              borderRadius="full"
              onClick={onCancel}
              disabled={isSaving}
            >
              Cancel
            </Button>
          )}
          <GradientButton loading={isSaving}>{submitLabel}</GradientButton>
        </Flex>
      </Stack>
    </form>
  );
}
