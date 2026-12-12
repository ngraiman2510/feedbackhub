import type { ButtonProps } from '@chakra-ui/react';
import type { MotionProps } from 'framer-motion';
import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { MotionButton } from './motion';

export interface GradientButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof MotionProps | 'color'>,
    Pick<ButtonProps, 'loading' | 'loadingText' | 'size' | 'width' | 'alignSelf'> {
  children: ReactNode;
  /** Style a child link as the button: `<GradientButton asChild><Link to="/x">Go</Link></GradientButton>` */
  asChild?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

/** Primary action. Like a native button it submits its form unless `type="button"` is set. */
export function GradientButton({
  children,
  type = 'submit',
  asChild,
  disabled,
  loading,
  loadingText = children,
  ...props
}: GradientButtonProps) {
  const isEnabled = !disabled && !loading;
  return (
    <MotionButton
      whileHover={isEnabled ? { scale: 1.02, y: -2 } : undefined}
      whileTap={isEnabled ? { scale: 0.98 } : undefined}
      type={asChild ? undefined : type}
      asChild={asChild}
      disabled={disabled}
      loading={loading}
      // Chakra hides the label while loading, which would leave the button without a name.
      loadingText={loadingText}
      size="lg"
      px="6"
      borderRadius="full"
      fontWeight="semibold"
      color="white"
      bgImage="linear-gradient(100deg, {colors.brand.700}, {colors.brand.500})"
      _hover={{ boxShadow: 'lg' }}
      {...props}
    >
      {children}
    </MotionButton>
  );
}
