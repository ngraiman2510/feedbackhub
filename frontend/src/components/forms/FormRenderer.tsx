import { Alert, Box, chakra, Flex, Heading, Input, Stack, Text, Textarea } from '@chakra-ui/react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ProjectLogo } from '@/components/projects/ProjectLogo';
import { FormField } from '@/components/ui/FormField';
import { GradientButton } from '@/components/ui/GradientButton';
import { getErrorCode, getFieldErrors } from '@/services/api';
import type { AnswerValue, FormSubmission, PublicForm, PublicFormField } from '@/types/form';
import { AIPrivacyNotice } from './AIPrivacyNotice';
import { ChoiceInput } from './ChoiceInput';
import { describeSubmitError } from './describeSubmitError';
import { countCharacters, isEmail, PURPOSES } from './formOptions';
import { RatingInput } from './RatingInput';

const TEXT_LIMITS = { short_text: 200, long_text: 5000, email: 320 };
const MAX_NAME_LENGTH = 100;
const EMAIL_ERROR = 'Enter a full email address, like name@example.com.';

type PublicFormContent = Omit<PublicForm, 'slug'>;

export interface FormRendererProps {
  form: PublicFormContent;
  /**
   * Sends the answers. If it fails, the form shows the error and keeps what was typed.
   * Leave it out for a preview, which can be tried but not sent.
   */
  onSubmit?: (submission: FormSubmission) => Promise<void>;
}

/** Keys are field ids, plus `name` and `email` for the person's own details. */
type Errors = Record<string, string>;

const tooLong = (limit: number) => `Keep this to ${limit.toLocaleString()} characters or fewer.`;

function checkText(value: string, limit: number): string | undefined {
  return countCharacters(value.trim()) > limit ? tooLong(limit) : undefined;
}

function checkAnswer(field: PublicFormField, value: AnswerValue | undefined): string | undefined {
  const isBlank = value === undefined || (typeof value === 'string' && !value.trim());
  if (isBlank) {
    if (!field.is_required) return undefined;
    if (field.field_type === 'rating') return 'Choose a rating.';
    if (field.field_type === 'multiple_choice') return 'Choose an option.';
    return 'Please fill this in.';
  }
  if (typeof value !== 'string' || field.field_type === 'multiple_choice') return undefined;
  if (field.field_type === 'rating') return undefined;
  if (field.field_type === 'email' && !isEmail(value.trim())) return EMAIL_ERROR;
  return checkText(value, TEXT_LIMITS[field.field_type]);
}

/** Finds which question a server error is about. Returns nothing if it is about the whole form. */
function placeServerError(
  error: unknown,
  fields: PublicFormField[],
  submission: FormSubmission,
): Errors {
  const errors: Errors = {};
  for (const [path, message] of Object.entries(getFieldErrors(error))) {
    const [root, index] = path.split('.');
    if (root === 'submitter_name') errors.name = message;
    if (root === 'submitter_email') errors.email = EMAIL_ERROR;
    const answer = root === 'answers' ? submission.answers[Number(index)] : undefined;
    if (answer) errors[answer.field_id] = message;
  }
  if (getErrorCode(error) === 'INVALID_ANSWER') {
    // The message starts with the question in quotes, such as "Rating" is required.
    const message = describeSubmitError(error).message;
    const field = fields
      .filter(({ label }) => message.startsWith(`"${label}"`))
      .sort((a, b) => b.label.length - a.label.length)[0];
    if (field) errors[field.id] = message;
  }
  return errors;
}

export function FormRenderer({ form, onSubmit }: FormRendererProps) {
  const isPreview = !onSubmit;
  const { title, description, purpose, project_name, project_logo_url, fields } = form;
  const uid = useId();
  const [answers, setAnswers] = useState<Record<number, AnswerValue>>({});
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<{ title: string; message: string } | null>(null);
  const [isSending, setIsSending] = useState(false);
  // State updates too late to stop a second tap in the same moment, so a ref guards as well.
  const isSendingRef = useRef(false);
  const honeypotRef = useRef<HTMLInputElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);

  const controlId = (key: string | number) => `${uid}-${key}`;

  useEffect(() => {
    if (formError) alertRef.current?.focus();
  }, [formError]);

  const clearError = (key: string | number) => {
    setErrors((current) =>
      key in current
        ? Object.fromEntries(Object.entries(current).filter(([other]) => other !== String(key)))
        : current,
    );
  };

  const setAnswer = (fieldId: number, value: AnswerValue | null) => {
    setAnswers((current) => {
      const next = { ...current };
      if (value === null) delete next[fieldId];
      else next[fieldId] = value;
      return next;
    });
    clearError(fieldId);
  };

  /** Shows errors and moves to the first one, in the order the questions appear. */
  const showErrors = (found: Errors): boolean => {
    setErrors(found);
    const first = [...fields.map((field) => String(field.id)), 'name', 'email'].find(
      (key) => found[key],
    );
    if (first) document.getElementById(controlId(first))?.focus();
    return first !== undefined;
  };

  const validate = (): Errors => {
    const found: [string, string | undefined][] = fields.map((field) => [
      String(field.id),
      checkAnswer(field, answers[field.id]),
    ]);
    found.push(['name', checkText(name, MAX_NAME_LENGTH)]);
    found.push(['email', email.trim() && !isEmail(email.trim()) ? EMAIL_ERROR : undefined]);
    return Object.fromEntries(found.filter((entry): entry is [string, string] => Boolean(entry[1])));
  };

  const buildSubmission = (): FormSubmission => ({
    ...(name.trim() && { submitter_name: name.trim() }),
    ...(email.trim() && { submitter_email: email.trim() }),
    website: honeypotRef.current?.value ?? '',
    answers: fields.flatMap((field) => {
      const value = answers[field.id];
      const answer = typeof value === 'string' ? value.trim() : value;
      return answer ? [{ field_id: field.id, value: answer }] : [];
    }),
  });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!onSubmit || isSendingRef.current) return;
    setFormError(null);
    if (showErrors(validate())) return;

    const submission = buildSubmission();
    isSendingRef.current = true;
    setIsSending(true);
    try {
      await onSubmit(submission);
    } catch (error) {
      if (!showErrors(placeServerError(error, fields, submission))) {
        setFormError(describeSubmitError(error));
      }
    } finally {
      isSendingRef.current = false;
      setIsSending(false);
    }
  };

  const renderField = (field: PublicFormField) => {
    const { label, is_required: required } = field;
    const id = controlId(field.id);
    const error = errors[field.id];
    const value = answers[field.id];
    const text = typeof value === 'string' ? value : '';

    switch (field.field_type) {
      case 'rating':
        return (
          <RatingInput
            id={id}
            label={label}
            required={required}
            error={error}
            value={typeof value === 'number' ? value : null}
            onChange={(rating) => setAnswer(field.id, rating)}
          />
        );
      case 'multiple_choice':
        return (
          <ChoiceInput
            id={id}
            label={label}
            required={required}
            error={error}
            options={field.options ?? []}
            systemKey={field.system_key}
            value={text}
            onChange={(option) => setAnswer(field.id, option)}
          />
        );
      case 'long_text':
        return (
          <FormField id={id} label={label} required={required} error={error}>
            <Textarea
              size="lg"
              borderRadius="xl"
              rows={4}
              autoresize
              maxH="96"
              value={text}
              onChange={(event) => setAnswer(field.id, event.target.value)}
            />
          </FormField>
        );
      default: {
        const isEmailField = field.field_type === 'email';
        return (
          <FormField id={id} label={label} required={required} error={error}>
            <Input
              size="lg"
              borderRadius="xl"
              type={isEmailField ? 'email' : 'text'}
              autoComplete={isEmailField ? 'email' : 'off'}
              value={text}
              onChange={(event) => setAnswer(field.id, event.target.value)}
            />
          </FormField>
        );
      }
    }
  };

  return (
    <chakra.form noValidate onSubmit={(event) => void handleSubmit(event)} w="full">
      <Stack gap="8">
        <Stack gap="4">
          <Flex align="center" gap="3" minW="0">
            <ProjectLogo name={project_name} logoUrl={project_logo_url} />
            <Text fontWeight="medium" color="fg.muted" minW="0" overflowWrap="anywhere">
              {project_name}
            </Text>
          </Flex>
          <Heading
            as={isPreview ? 'h3' : 'h1'}
            size={{ base: '3xl', md: isPreview ? '3xl' : '4xl' }}
            letterSpacing="tight"
            overflowWrap="anywhere"
          >
            {title}
          </Heading>
          {description && (
            <Text color="fg.muted" whiteSpace="pre-line" overflowWrap="anywhere">
              {description}
            </Text>
          )}
          {fields.some((field) => field.is_required) && (
            <Text textStyle="sm" color="fg.muted">
              Questions marked with{' '}
              <Box as="span" color="fg.error">
                *
              </Box>{' '}
              need an answer.
            </Text>
          )}
        </Stack>

        {fields.map((field) => (
          <Box key={field.id}>{renderField(field)}</Box>
        ))}

        <Stack as="section" aria-labelledby={controlId('about')} gap="5" borderTopWidth="1px" pt="6">
          <Box>
            <Heading as={isPreview ? 'h4' : 'h2'} id={controlId('about')} size="md">
              About you (optional)
            </Heading>
            <Text textStyle="sm" color="fg.muted" mt="1">
              {purpose === 'review'
                ? `If ${project_name} publishes your review, your name appears with it. Your email does not.`
                : `Only ${project_name} sees this, in case they want to reply.`}
            </Text>
          </Box>
          <FormField id={controlId('name')} label="Your name" error={errors.name}>
            <Input
              size="lg"
              borderRadius="xl"
              autoComplete="name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                clearError('name');
              }}
            />
          </FormField>
          <FormField id={controlId('email')} label="Your email" error={errors.email}>
            <Input
              type="email"
              size="lg"
              borderRadius="xl"
              autoComplete="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                clearError('email');
              }}
            />
          </FormField>
        </Stack>

        {!isPreview && (
          // A trap for bots that fill in every input. The extra attributes keep password
          // managers and autofill away, because a filled value silently drops the response.
          <Box position="absolute" left="-9999px" boxSize="1px" overflow="hidden" aria-hidden>
            <label htmlFor={controlId('website')}>Leave this empty</label>
            <input
              ref={honeypotRef}
              id={controlId('website')}
              type="text"
              name="website"
              defaultValue=""
              tabIndex={-1}
              autoComplete="off"
              data-1p-ignore
              data-bwignore
              data-lpignore="true"
              data-form-type="other"
            />
          </Box>
        )}

        <AIPrivacyNotice />

        {formError && (
          <Alert.Root ref={alertRef} status="error" tabIndex={-1} borderRadius="xl">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>{formError.title}</Alert.Title>
              <Alert.Description>{formError.message}</Alert.Description>
            </Alert.Content>
          </Alert.Root>
        )}

        <GradientButton
          size="xl"
          width="full"
          disabled={isPreview}
          loading={isSending}
          loadingText="Sending"
        >
          {PURPOSES[purpose].submitLabel}
        </GradientButton>
      </Stack>
    </chakra.form>
  );
}
