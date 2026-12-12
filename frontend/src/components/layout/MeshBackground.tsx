import { Box } from '@chakra-ui/react';

/** Decorative backdrop for login and public pages. Place it anywhere inside the page. */
export function MeshBackground() {
  return (
    <Box position="fixed" inset="0" zIndex="-1" overflow="hidden" pointerEvents="none" aria-hidden>
      <Box
        position="absolute"
        inset="0"
        bgImage={{
          _light: 'linear-gradient(135deg, {colors.brand.50}, {colors.ink.50} 55%, {colors.marker.50})',
          _dark: 'linear-gradient(135deg, {colors.brand.950}, {colors.ink.950} 60%)',
        }}
      />
      <Box
        position="absolute"
        top="-24"
        left="15%"
        boxSize="96"
        borderRadius="full"
        filter="blur(64px)"
        opacity="0.35"
        bg={{ _light: 'brand.200', _dark: 'brand.800' }}
        animation="pulse"
        animationDuration="6s"
        _motionReduce={{ animation: 'none' }}
      />
      <Box
        position="absolute"
        bottom="-24"
        right="15%"
        boxSize="96"
        borderRadius="full"
        filter="blur(64px)"
        opacity={{ _light: '0.35', _dark: '0.12' }}
        bg="marker.300"
        animation="pulse"
        animationDuration="8s"
        _motionReduce={{ animation: 'none' }}
      />
    </Box>
  );
}
