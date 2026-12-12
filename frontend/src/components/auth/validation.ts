const MIN_PASSWORD_CHARACTERS = 8;
const MAX_PASSWORD_BYTES = 72;

export const PASSWORD_HINT = `At least ${MIN_PASSWORD_CHARACTERS} characters.`;

/** Catches typing mistakes. The server makes the final decision. */
export function getEmailError(email: string): string | undefined {
  const trimmed = email.trim();
  if (!trimmed) return 'Enter your email address.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return 'Enter a full email address, like name@example.com.';
  }
  return undefined;
}

export function getNewPasswordError(password: string): string | undefined {
  if (!password) return 'Choose a password.';
  // Spread counts an emoji as one character, as the server does.
  if ([...password].length < MIN_PASSWORD_CHARACTERS) {
    return `Use at least ${MIN_PASSWORD_CHARACTERS} characters.`;
  }
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) {
    return `This password is too long. Use up to ${MAX_PASSWORD_BYTES} characters, or fewer if it has accents or emoji.`;
  }
  return undefined;
}

type FieldErrors = Record<string, string | undefined>;

/**
 * Moves focus to the first field with an error, and returns whether there was one. List the
 * errors in the order the fields appear, under each input's `name`.
 */
export function focusFirstError(form: HTMLFormElement, errors: FieldErrors): boolean {
  const name = Object.keys(errors).find((key) => errors[key]);
  if (!name) return false;
  const field = form.elements.namedItem(name);
  if (field instanceof HTMLElement) field.focus();
  return true;
}
