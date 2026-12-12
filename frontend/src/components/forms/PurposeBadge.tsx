import { Badge } from '@chakra-ui/react';
import type { FormPurpose } from '@/types';
import { PURPOSES } from './formOptions';

export function PurposeBadge({ purpose }: { purpose: FormPurpose }) {
  const { label, icon: Icon } = PURPOSES[purpose];
  return (
    <Badge colorPalette="brand" variant="subtle" flexShrink="0">
      <Icon size={12} aria-hidden />
      {label}
    </Badge>
  );
}
