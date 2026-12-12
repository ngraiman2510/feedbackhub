import { createToaster } from '@chakra-ui/react';

/** Call from anywhere: `toaster.success({ title: 'Saved' })` or `toaster.error({ title })`. */
export const toaster = createToaster({ placement: 'bottom-end', pauseOnPageIdle: true });
