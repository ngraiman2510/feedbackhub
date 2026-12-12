import { Box, Button, chakra, Flex, Stack, Text } from '@chakra-ui/react';
import { FolderKanban, LayoutDashboard, LogOut, Settings, UserRound } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';

interface MainNavProps {
  /** Called when a link is chosen, so the phone menu can close. */
  onNavigate?: () => void;
}

const LINKS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, matches: /^\/dashboard/ },
  // Form and feedback pages belong to a project.
  { to: '/projects', label: 'Projects', icon: FolderKanban, matches: /^\/(projects|forms|feedback)/ },
  { to: '/settings', label: 'Settings', icon: Settings, matches: /^\/settings/ },
  { to: '/profile', label: 'Profile', icon: UserRound, matches: /^\/profile/ },
];

const NavItem = chakra(Link);

export function MainNav({ onNavigate }: MainNavProps) {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = () => {
    setIsLoggingOut(true);
    // ProtectedRoute shows /login once the user is gone.
    void logout();
  };

  return (
    <Flex direction="column" flex="1" gap="6">
      <Stack as="nav" aria-label="Main" gap="1">
        {LINKS.map(({ to, label, icon: Icon, matches }) => (
          <NavItem
            key={to}
            to={to}
            onClick={onNavigate}
            aria-current={matches.test(pathname) ? 'page' : undefined}
            display="flex"
            alignItems="center"
            gap="3"
            px="3"
            py="2.5"
            borderRadius="lg"
            fontWeight="medium"
            color="fg.muted"
            focusVisibleRing="outside"
            transition="colors"
            _hover={{ bg: 'bg.muted', color: 'fg' }}
            _currentPage={{ bg: 'brand.muted', color: 'brand.fg' }}
          >
            <Icon size={18} aria-hidden />
            {label}
          </NavItem>
        ))}
      </Stack>
      <Box mt="auto" borderTopWidth="1px" pt="4">
        <Text px="3" mb="2" textStyle="sm" color="fg.muted" truncate title={user?.email}>
          {user?.full_name || user?.email}
        </Text>
        <Button
          variant="ghost"
          w="full"
          px="3"
          justifyContent="flex-start"
          gap="3"
          color="fg.muted"
          onClick={handleLogout}
          loading={isLoggingOut}
          loadingText="Logging out"
        >
          <LogOut size={18} aria-hidden />
          Log out
        </Button>
      </Box>
    </Flex>
  );
}
