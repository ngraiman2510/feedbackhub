import { Box, chakra, Flex, Heading, IconButton, SimpleGrid, Switch, Text } from '@chakra-ui/react';
import { Inbox, Pencil, Share2, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { GlassCard } from '@/components/ui/GlassCard';
import { useUpdateForm } from '@/hooks/useForms';
import { toaster } from '@/lib/toaster';
import { getErrorMessage } from '@/services/api';
import type { FormListItem } from '@/types/form';
import { PurposeBadge } from './PurposeBadge';

const SECTIONS = [
  { segment: 'edit', label: 'Edit', icon: Pencil },
  { segment: 'share', label: 'Share', icon: Share2 },
  { segment: 'responses', label: 'Responses', icon: Inbox },
];

const StyledLink = chakra(Link);

interface FormCardProps {
  form: FormListItem;
  onDelete: () => void;
}

export function FormCard({ form, onDelete }: FormCardProps) {
  const updateForm = useUpdateForm();
  // Show the new state right away. It goes back by itself if saving fails.
  const isActive =
    (updateForm.isPending ? updateForm.variables.changes.is_active : undefined) ?? form.is_active;

  const handleToggle = (nextActive: boolean) => {
    // Ignored instead of disabled, so the switch keeps keyboard focus.
    if (updateForm.isPending) return;
    updateForm.mutate(
      { formId: form.id, changes: { is_active: nextActive } },
      {
        onError: (error) => {
          toaster.error({
            title: nextActive ? 'The form was not turned on' : 'The form was not turned off',
            description: getErrorMessage(error),
          });
        },
      },
    );
  };

  return (
    <GlassCard h="full" p="0" display="flex" flexDirection="column" overflow="hidden">
      <Flex direction="column" gap="4" p="5" flex="1">
        <Flex align="center" justify="space-between" gap="3">
          <PurposeBadge purpose={form.purpose} />
          <IconButton
            size="sm"
            variant="ghost"
            colorPalette="red"
            aria-label={`Delete ${form.title}`}
            onClick={onDelete}
          >
            <Trash2 />
          </IconButton>
        </Flex>
        <Box flex="1" minW="0">
          <Heading as="h2" size="lg" overflowWrap="anywhere">
            <StyledLink
              to={`/forms/${form.id}/edit`}
              borderRadius="sm"
              focusVisibleRing="outside"
              _hover={{ color: 'brand.fg' }}
            >
              {form.title}
            </StyledLink>
          </Heading>
          {form.description && (
            <Text color="fg.muted" textStyle="sm" lineClamp="2" overflowWrap="anywhere" mt="1">
              {form.description}
            </Text>
          )}
        </Box>
        <Flex align="flex-end" justify="space-between" gap="4" wrap="wrap">
          <Flex align="baseline" gap="2">
            <Text as="span" fontFamily="heading" fontWeight="bold" fontSize="3xl" lineHeight="1">
              {form.response_count.toLocaleString()}
            </Text>
            <Text as="span" color="fg.muted" textStyle="sm">
              {form.response_count === 1 ? 'response' : 'responses'}
            </Text>
          </Flex>
          <Switch.Root
            colorPalette="brand"
            checked={isActive}
            onCheckedChange={({ checked }) => handleToggle(checked)}
          >
            <Switch.HiddenInput />
            <Switch.Label srOnly>Accept responses to {form.title}</Switch.Label>
            {/* The switch already tells screen readers whether it is on. */}
            <Text aria-hidden textStyle="sm" fontWeight="medium" color="fg.muted">
              {isActive ? 'Open' : 'Turned off'}
            </Text>
            <Switch.Control />
          </Switch.Root>
        </Flex>
      </Flex>
      <SimpleGrid columns={3} borderTopWidth="1px">
        {SECTIONS.map(({ segment, label, icon: Icon }) => (
          <StyledLink
            key={segment}
            to={`/forms/${form.id}/${segment}`}
            aria-label={`${label}: ${form.title}`}
            display="flex"
            alignItems="center"
            justifyContent="center"
            gap="2"
            py="3.5"
            textStyle="sm"
            fontWeight="medium"
            color="fg.muted"
            focusVisibleRing="inside"
            transition="colors"
            _hover={{ bg: 'brand.subtle', color: 'brand.fg' }}
          >
            <Icon size={16} aria-hidden />
            {label}
          </StyledLink>
        ))}
      </SimpleGrid>
    </GlassCard>
  );
}
