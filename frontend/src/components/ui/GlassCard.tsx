import type { ReactNode } from 'react';
import { MotionBox, type MotionBoxStyleProps } from './motion';

export interface GlassCardProps extends MotionBoxStyleProps {
  children: ReactNode;
  className?: string;
  /** Lift on hover. Turn off for large containers, such as a card holding a whole form. */
  interactive?: boolean;
}

export function GlassCard({ children, interactive = true, ...props }: GlassCardProps) {
  return (
    <MotionBox
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={interactive ? { scale: 1.02, y: -5 } : undefined}
      p="6"
      borderRadius="2xl"
      bg="bg.panel/80"
      backdropFilter="blur(16px)"
      borderWidth="1px"
      borderColor="border"
      boxShadow="sm"
      _hover={interactive ? { boxShadow: 'lg', borderColor: 'brand.border' } : undefined}
      {...props}
    >
      {children}
    </MotionBox>
  );
}
