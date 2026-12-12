// Remembers the page someone wanted before they were asked to log in.

const STORAGE_KEY = 'feedbackhub-return-to';
const DEFAULT_PATH = '/dashboard';

/** Accepts only paths inside this app, so a crafted value cannot redirect elsewhere. */
function toSafePath(value: unknown): string {
  if (typeof value !== 'string') return DEFAULT_PATH;
  try {
    const url = new URL(value, window.location.origin);
    if (!value.startsWith('/') || url.origin !== window.location.origin) return DEFAULT_PATH;
    // "/.//example.com" normalizes to "//example.com", which browsers read as another site.
    if (url.pathname.startsWith('//')) return DEFAULT_PATH;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return DEFAULT_PATH;
  }
}

/** Reads the path ProtectedRoute saved in the router's `location.state`. */
export function getReturnTo(state: unknown): string {
  const from =
    typeof state === 'object' && state !== null && 'from' in state ? state.from : undefined;
  return toSafePath(from);
}

/** Router state is lost when leaving for Google, so call this before redirecting there. */
export function saveReturnTo(path: string): void {
  sessionStorage.setItem(STORAGE_KEY, path);
}

/** Returns the saved path after the Google redirect and forgets it. */
export function consumeReturnTo(): string {
  const path = sessionStorage.getItem(STORAGE_KEY);
  sessionStorage.removeItem(STORAGE_KEY);
  return toSafePath(path);
}
