import type { HTMLChakraProps } from '@chakra-ui/react';
import type { MotionProps, Variants } from 'framer-motion';
import { Children, type ReactNode } from 'react';
import { MotionLi, MotionUl } from './motion';

export interface AnimatedListProps extends Omit<HTMLChakraProps<'ul'>, keyof MotionProps> {
  /** Any number of items, including none or one. Give each a `key`. */
  children?: ReactNode;
}

const listVariants: Variants = { visible: { transition: { staggerChildren: 0.1 } } };
const itemVariants: Variants = { hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } };

/**
 * A vertical list by default. For a grid, pass style props, for example
 * `display="grid" gridTemplateColumns={{ base: '1fr', md: 'repeat(2, 1fr)' }}`.
 */
export function AnimatedList({ children, ...props }: AnimatedListProps) {
  return (
    <MotionUl
      // Safari drops list semantics when the bullets are removed, so state the role.
      role="list"
      initial="hidden"
      animate="visible"
      variants={listVariants}
      listStyleType="none"
      display="flex"
      flexDirection="column"
      gap="4"
      {...props}
    >
      {Children.toArray(children).map((child, index) => (
        <MotionLi
          key={typeof child === 'object' && 'key' in child ? child.key : index}
          variants={itemVariants}
          minW="0"
        >
          {child}
        </MotionLi>
      ))}
    </MotionUl>
  );
}
