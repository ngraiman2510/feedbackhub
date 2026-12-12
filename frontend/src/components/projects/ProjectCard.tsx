import { Badge, chakra, Flex, Heading, SimpleGrid, Text } from '@chakra-ui/react';
import { ClipboardList, Globe, Lock, MessagesSquare, Settings, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { GlassCard } from '@/components/ui/GlassCard';
import type { Project } from '@/types/project';
import { ProjectLogo } from './ProjectLogo';

const SECTIONS = [
  { segment: 'forms', label: 'Forms', icon: ClipboardList },
  { segment: 'feedback', label: 'Feedback', icon: MessagesSquare },
  { segment: 'reviews', label: 'Reviews', icon: Star },
  { segment: 'settings', label: 'Settings', icon: Settings },
];

const StyledLink = chakra(Link);

export function ProjectCard({ project }: { project: Project }) {
  const VisibilityIcon = project.is_public ? Globe : Lock;
  return (
    <GlassCard h="full" p="0" display="flex" flexDirection="column" overflow="hidden">
      <Flex gap="4" p="5" flex="1">
        <ProjectLogo name={project.name} logoUrl={project.logo_url} />
        <Flex direction="column" align="flex-start" gap="1.5" minW="0" flex="1">
          <Heading as="h2" size="lg" maxW="full" overflowWrap="anywhere">
            <StyledLink
              to={`/projects/${project.id}/forms`}
              borderRadius="sm"
              focusVisibleRing="outside"
              _hover={{ color: 'brand.fg' }}
            >
              {project.name}
            </StyledLink>
          </Heading>
          <Badge variant={project.is_public ? 'subtle' : 'outline'} colorPalette={project.is_public ? 'brand' : 'gray'}>
            <VisibilityIcon size={12} aria-hidden />
            {project.is_public ? 'Public page on' : 'Private'}
          </Badge>
          <Text color="fg.muted" textStyle="sm" lineClamp="2" overflowWrap="anywhere" mt="1">
            {project.description ?? 'No description yet.'}
          </Text>
        </Flex>
      </Flex>
      <SimpleGrid columns={4} borderTopWidth="1px">
        {SECTIONS.map(({ segment, label, icon: Icon }) => (
          <StyledLink
            key={segment}
            to={`/projects/${project.id}/${segment}`}
            aria-label={`${label} for ${project.name}`}
            display="flex"
            flexDirection="column"
            alignItems="center"
            gap="1"
            py="3"
            textStyle="xs"
            fontWeight="medium"
            color="fg.muted"
            focusVisibleRing="inside"
            transition="colors"
            _hover={{ bg: 'brand.subtle', color: 'brand.fg' }}
          >
            <Icon size={18} aria-hidden />
            {label}
          </StyledLink>
        ))}
      </SimpleGrid>
    </GlassCard>
  );
}
