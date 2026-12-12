import type { ReactNode } from 'react';
import { MotionBox, type MotionBoxStyleProps } from '@/components/ui/motion';

export interface PageWrapperProps extends Omit<MotionBoxStyleProps, 'title'> {
  children: ReactNode;
  /** Sets the browser tab title. */
  title?: string;
}

/** Fades a page in and fills the space its layout leaves, so content can be centered in it. */
export function PageWrapper({ children, title, ...props }: PageWrapperProps) {
  return (
    <MotionBox
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      transition={{ duration: 0.3 }}
      flex="1"
      w="full"
      minW="0"
      {...props}
    >
      {title && <title>{`${title} | FeedbackHub`}</title>}
      {children}
    </MotionBox>
  );
}
