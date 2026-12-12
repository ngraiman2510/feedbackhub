import { chakra, Flex } from '@chakra-ui/react';
import { Link, useLocation } from 'react-router-dom';

interface ProjectNavProps {
  projectId: number;
}

const SECTIONS = [
  { segment: 'forms', label: 'Forms', itemPath: /^\/forms\// },
  { segment: 'feedback', label: 'Feedback', itemPath: /^\/feedback\// },
  { segment: 'reviews', label: 'Reviews', itemPath: null },
  { segment: 'settings', label: 'Settings', itemPath: null },
];

const TabLink = chakra(Link);

export function ProjectNav({ projectId }: ProjectNavProps) {
  const { pathname } = useLocation();
  return (
    <Flex
      as="nav"
      aria-label="Project"
      gap="1"
      overflowX="auto"
      borderBottomWidth="1px"
      px={{ base: '4', md: '8' }}
    >
      {SECTIONS.map(({ segment, label, itemPath }) => {
        const to = `/projects/${projectId}/${segment}`;
        const isActive =
          pathname === to || pathname.startsWith(`${to}/`) || Boolean(itemPath?.test(pathname));
        return (
          <TabLink
            key={segment}
            to={to}
            aria-current={isActive ? 'page' : undefined}
            flexShrink="0"
            px="3"
            py="3"
            fontWeight="medium"
            textStyle="sm"
            color="fg.muted"
            borderBottomWidth="3px"
            borderColor="transparent"
            focusVisibleRing="inside"
            transition="colors"
            _hover={{ color: 'fg' }}
            _currentPage={{ color: 'fg', borderColor: 'brand.solid' }}
          >
            {label}
          </TabLink>
        );
      })}
    </Flex>
  );
}
