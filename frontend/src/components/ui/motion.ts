import { Box, Button, chakra, Input, type BoxProps } from '@chakra-ui/react';
import { motion, type MotionProps } from 'framer-motion';

/** Chakra style props without the few names Framer Motion uses for itself, like `transition`. */
export type MotionBoxStyleProps = Omit<BoxProps, keyof MotionProps>;

export const MotionBox = motion.create(Box);
export const MotionButton = motion.create(Button);
export const MotionInput = motion.create(Input);
export const MotionUl = motion.create(chakra.ul);
export const MotionLi = motion.create(chakra.li);
