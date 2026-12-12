import { Link } from '@chakra-ui/react';
import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router-dom';

interface TextLinkProps {
  to: string;
  /** Router state, such as the page to return to after login. */
  state?: object;
  children: ReactNode;
}

export function TextLink({ to, state, children }: TextLinkProps) {
  return (
    <Link asChild color="brand.fg" fontWeight="medium" variant="underline">
      <RouterLink to={to} state={state}>
        {children}
      </RouterLink>
    </Link>
  );
}
