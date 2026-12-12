import { Center, Image } from '@chakra-ui/react';
import { useState } from 'react';

interface ProjectLogoProps {
  name: string;
  logoUrl: string | null;
  size?: 'md' | 'lg';
}

const SIZES = {
  md: { boxSize: '12', fontSize: 'xl', borderRadius: 'lg' },
  lg: { boxSize: '20', fontSize: '4xl', borderRadius: '2xl' },
} as const;

/** The logo, or the first letter of the name when there is none or it can't be loaded. */
export function ProjectLogo({ name, logoUrl, size = 'md' }: ProjectLogoProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  // Decorative, because the name is always written next to it.
  if (logoUrl && logoUrl !== failedUrl) {
    return (
      <Image
        src={logoUrl}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(logoUrl)}
        flexShrink="0"
        objectFit="contain"
        bg="white"
        borderWidth="1px"
        {...SIZES[size]}
      />
    );
  }
  return (
    <Center
      aria-hidden
      flexShrink="0"
      bg="marker.solid"
      color="marker.contrast"
      fontFamily="heading"
      fontWeight="bold"
      {...SIZES[size]}
    >
      {Array.from(name.trim())[0]?.toUpperCase()}
    </Center>
  );
}
