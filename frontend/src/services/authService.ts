import type { AuthTokens, User } from '@/types';
import type {
  GoogleAuthorization,
  GoogleCallbackInput,
  MessageResponse,
  PasswordResetInput,
  ProfileInput,
} from '@/types/auth';
import api from './api';

// Login, registration, and logout live in AuthContext, because they also change the session.

export async function getGoogleAuthorizationUrl(): Promise<string> {
  const { data } = await api.get<GoogleAuthorization>('/auth/google');
  return data.authorization_url;
}

/** Leaves the app. Kept separate so tests can replace it. */
export function openExternalPage(url: string): void {
  window.location.assign(url);
}

/** The server also compares `state` with the cookie it set when the flow started. */
export async function exchangeGoogleCode(params: GoogleCallbackInput): Promise<AuthTokens> {
  const { data } = await api.get<AuthTokens>('/auth/google/callback', { params });
  return data;
}

export async function requestPasswordReset(email: string): Promise<MessageResponse> {
  const { data } = await api.post<MessageResponse>('/auth/forgot-password', { email });
  return data;
}

export async function resetPassword(input: PasswordResetInput): Promise<void> {
  await api.post('/auth/reset-password', input);
}

export async function updateProfile(input: ProfileInput): Promise<User> {
  const { data } = await api.put<User>('/auth/me', input);
  return data;
}
