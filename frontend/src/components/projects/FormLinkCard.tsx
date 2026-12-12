import { Box, Center, chakra, Flex, Heading, Text } from '@chakra-ui/react';
import { ArrowRight, ClipboardList, Lightbulb, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { GlassCard } from '@/components/ui/GlassCard';
import type { FormPurpose } from '@/types';
import type { PublicProjectForm } from '@/types/project';

const PURPOSES: Record<FormPurpose, { invitation: string; icon: typeof Star }> = {
  feedback: { invitation: 'Share an idea or report a problem', icon: Lightbulb },
  review: { invitation: 'Leave a review', icon: Star },
  survey: { invitation: 'Answer a few questions', icon: ClipboardList },
};

const CardLink = chakra(Link);

export function FormLinkCard({ form }: { form: PublicProjectForm }) {
  const { invitation, icon: Icon } = PURPOSES[form.purpose];
  return (
    <GlassCard p="0">
      <CardLink
        to={`/f/${form.slug}`}
        className="group"
        display="flex"
        alignItems="center"
        gap="4"
        p="5"
        borderRadius="2xl"
        focusVisibleRing="outside"
      >
        <Center boxSize="11" flexShrink="0" borderRadius="lg" bg="brand.muted" color="brand.fg">
          <Icon size={22} aria-hidden />
        </Center>
        <Flex direction="column" gap="0.5" flex="1" minW="0" overflowWrap="anywhere">
          <Heading as="h3" size="md">
            {form.title}
          </Heading>
          <Text color="fg.muted" textStyle="sm" whiteSpace="pre-line">
            {form.description ?? invitation}
          </Text>
        </Flex>
        <Box
          color="brand.fg"
          flexShrink="0"
          transition="transform"
          _groupHover={{ transform: 'translateX(4px)' }}
        >
          <ArrowRight size={20} aria-hidden />
        </Box>
      </CardLink>
    </GlassCard>
  );
}
