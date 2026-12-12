import { Box, chakra, Flex, Heading, Text } from '@chakra-ui/react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { FormListItem } from '@/types/form';
import { PurposeBadge } from './PurposeBadge';

const SECTIONS = [
  { segment: 'edit', label: 'Edit' },
  { segment: 'share', label: 'Share' },
  { segment: 'responses', label: 'Responses' },
] as const;

interface FormHeaderProps {
  form: FormListItem;
  current: (typeof SECTIONS)[number]['segment'];
}

const StyledLink = chakra(Link);

export function BackToForms({ projectId }: { projectId: number }) {
  return (
    <StyledLink
      to={`/projects/${projectId}/forms`}
      display="inline-flex"
      alignItems="center"
      gap="1.5"
      textStyle="sm"
      fontWeight="medium"
      color="fg.muted"
      borderRadius="sm"
      focusVisibleRing="outside"
      _hover={{ color: 'brand.fg' }}
    >
      <ArrowLeft size={16} aria-hidden />
      All forms
    </StyledLink>
  );
}

/** The title of a form and the links between its three pages. */
export function FormHeader({ form, current }: FormHeaderProps) {
  return (
    <Box>
      <BackToForms projectId={form.project_id} />
      <Heading as="h1" size="3xl" mt="3" overflowWrap="anywhere">
        {form.title}
      </Heading>
      <Flex align="center" wrap="wrap" columnGap="3" rowGap="1" mt="2" textStyle="sm" color="fg.muted">
        <PurposeBadge purpose={form.purpose} />
        <Text>{form.is_active ? 'Open for responses' : 'Turned off'}</Text>
      </Flex>
      <Flex as="nav" aria-label="Form" gap="2" mt="5" wrap="wrap">
        {SECTIONS.map(({ segment, label }) => (
          <StyledLink
            key={segment}
            to={`/forms/${form.id}/${segment}`}
            aria-current={segment === current ? 'page' : undefined}
            px="4"
            py="2"
            borderRadius="full"
            borderWidth="1px"
            textStyle="sm"
            fontWeight="medium"
            focusVisibleRing="outside"
            transition="colors"
            _hover={{ bg: 'bg.muted' }}
            _currentPage={{ bg: 'brand.muted', color: 'brand.fg', borderColor: 'brand.border' }}
          >
            {label}
          </StyledLink>
        ))}
      </Flex>
    </Box>
  );
}
