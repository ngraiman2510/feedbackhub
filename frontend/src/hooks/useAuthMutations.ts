import { useMutation } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { saveReturnTo } from '@/lib/returnTo';
import { getAccessToken } from '@/lib/tokens';
import {
  getGoogleAuthorizationUrl,
  openExternalPage,
  requestPasswordReset,
  resetPassword,
  updateProfile,
} from '@/services/authService';
import type { PasswordResetInput, ProfileInput } from '@/types/auth';

/** Sends the browser to Google. `isLeaving` stays true until the page is gone. */
export function useGoogleLogin(returnTo: string) {
  const { mutate, reset, isPending, isSuccess, error } = useMutation({
    mutationFn: async () => {
      const url = await getGoogleAuthorizationUrl();
      saveReturnTo(returnTo);
      openExternalPage(url);
    },
  });

  // Browsers can restore this page as it was when someone presses Back at Google, which would
  // leave the button loading forever.
  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) reset();
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, [reset]);

  return { start: () => mutate(), isLeaving: isPending || isSuccess, error };
}

export function useRequestPasswordReset() {
  return useMutation({ mutationFn: requestPasswordReset });
}

/** Sets the new password, then ends any session in this browser. */
export function useResetPassword() {
  const { logout } = useAuth();
  return useMutation({
    mutationFn: async (input: PasswordResetInput) => {
      await resetPassword(input);
      if (getAccessToken() !== null) await logout();
    },
  });
}

export function useUpdateProfile() {
  const { refreshUser } = useAuth();
  return useMutation({
    mutationFn: async (input: ProfileInput) => {
      const saved = await updateProfile(input);
      // The change is already saved, so a failed reload is not a failed save.
      await refreshUser().catch(() => undefined);
      return saved;
    },
  });
}
