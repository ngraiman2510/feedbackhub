import { QueryClient } from '@tanstack/react-query';
import { render, type RenderResult } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppProviders } from '@/components/AppProviders';
import type { User } from '@/types';

interface RenderOptions {
  /** The address to start at. */
  route?: string;
  /** The route pattern, when the component reads URL params, such as `/forms/:formId/edit`. */
  path?: string;
}

interface ProviderRenderResult extends RenderResult {
  user: UserEvent;
  queryClient: QueryClient;
}

export const testUser: User = {
  id: 1,
  email: 'ada@example.com',
  full_name: 'Ada Lovelace',
  is_active: true,
  is_verified: true,
  oauth_provider: null,
  created_at: '2026-01-01T00:00:00Z',
};

/**
 * Renders with the same providers as the app, plus a router. To start logged in, call
 * `setTokens(...)` first and add an msw handler for `/auth/me` that returns `testUser`.
 */
export function renderWithProviders(
  ui: ReactElement,
  { route = '/', path }: RenderOptions = {},
): ProviderRenderResult {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const result = render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        {path ? (
          <Routes>
            <Route path={path} element={ui} />
          </Routes>
        ) : (
          ui
        )}
      </MemoryRouter>
    </AppProviders>,
  );
  return { ...result, user: userEvent.setup(), queryClient };
}
