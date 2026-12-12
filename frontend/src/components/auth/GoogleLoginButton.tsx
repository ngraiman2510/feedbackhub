import { chakra, Stack } from '@chakra-ui/react';
import { useLocation } from 'react-router-dom';
import { MotionButton } from '@/components/ui/motion';
import { useGoogleLogin } from '@/hooks/useAuthMutations';
import { getReturnTo } from '@/lib/returnTo';
import { getErrorCode, getErrorMessage } from '@/services/api';
import { FormAlert } from './FormAlert';

function GoogleMark() {
  return (
    <chakra.svg viewBox="0 0 48 48" boxSize="5" aria-hidden>
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </chakra.svg>
  );
}

export function GoogleLoginButton() {
  const location = useLocation();
  const { start, isLeaving, error } = useGoogleLogin(getReturnTo(location.state));

  return (
    <Stack gap="3">
      <MotionButton
        type="button"
        variant="outline"
        size="lg"
        w="full"
        borderRadius="full"
        borderColor="border.control"
        bg="bg.panel"
        _hover={{ bg: 'bg.subtle' }}
        whileHover={isLeaving ? undefined : { scale: 1.02, y: -2 }}
        whileTap={isLeaving ? undefined : { scale: 0.98 }}
        onClick={start}
        loading={isLeaving}
        loadingText="Opening Google"
      >
        <GoogleMark />
        Continue with Google
      </MotionButton>
      {error && (
        <FormAlert>
          {getErrorCode(error) === 'GOOGLE_NOT_CONFIGURED'
            ? 'Google login is not set up here yet. Please use your email and password instead.'
            : getErrorMessage(error)}
        </FormAlert>
      )}
    </Stack>
  );
}
