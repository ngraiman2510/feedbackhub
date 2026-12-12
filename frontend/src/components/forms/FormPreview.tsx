import { Box, Heading, Text } from '@chakra-ui/react';
import type { FormPurpose } from '@/types';
import { toFieldInput, type FormDraft } from './formDraft';
import { FormRenderer } from './FormRenderer';

interface FormPreviewProps {
  draft: FormDraft;
  purpose: FormPurpose;
  projectName: string;
  projectLogoUrl: string | null;
}

/** Shows the draft through the same component customers see. */
export function FormPreview({ draft, purpose, projectName, projectLogoUrl }: FormPreviewProps) {
  return (
    <Box as="section" aria-labelledby="preview-heading">
      <Heading as="h2" id="preview-heading" size="lg">
        Preview
      </Heading>
      <Text textStyle="sm" color="fg.muted" mb="4">
        This is what customers see. Try it out: nothing you enter here is saved.
      </Text>
      <Box p={{ base: '5', md: '6' }} bg="bg.panel" borderWidth="1px" borderRadius="2xl" boxShadow="md">
        <FormRenderer
          form={{
            title: draft.title.trim() || 'Untitled form',
            description: draft.description.trim() || null,
            purpose,
            project_name: projectName,
            project_logo_url: projectLogoUrl,
            fields: draft.fields.map((field) => ({
              id: field.key,
              label: field.label.trim() || 'Untitled question',
              field_type: field.field_type,
              options: toFieldInput(field).options ?? null,
              is_required: field.is_required,
              system_key: field.system_key,
            })),
          }}
        />
      </Box>
    </Box>
  );
}
