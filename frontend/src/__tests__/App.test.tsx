import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppRoutes } from '@/App';
import { useAuth } from '@/hooks/useAuth';
import { getAccessToken, setTokens } from '@/lib/tokens';
import { renderWithProviders, testUser } from './renderWithProviders';
import { apiUrl, server } from './server';

function LocationProbe() {
  const { pathname, state } = useLocation();
  return <output data-testid="location">{JSON.stringify({ pathname, state })}</output>;
}

const currentLocation = (): unknown => JSON.parse(screen.getByTestId('location').textContent);

function LoginProbe() {
  const { login } = useAuth();
  return <button onClick={() => void login('ada@example.com', 'secret-password')}>probe login</button>;
}

const renderApp = (route: string) =>
  renderWithProviders(
    <>
      <AppRoutes />
      <LocationProbe />
      <LoginProbe />
    </>,
    { route },
  );

function logIn() {
  setTokens({ access_token: 'access', refresh_token: 'refresh' });
  server.use(http.get(apiUrl('/auth/me'), () => HttpResponse.json(testUser)));
}

const PRIVATE_ROUTES = [
  '/dashboard',
  '/settings',
  '/profile',
  '/projects',
  '/projects/7/settings',
  '/projects/7/forms',
  '/projects/7/forms/new',
  '/forms/3/edit',
  '/forms/3/share',
  '/forms/3/responses',
  '/projects/7/feedback',
  '/feedback/5',
  '/projects/7/reviews',
];
const PUBLIC_ROUTES = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/auth/callback',
  '/p/acme',
  '/f/abc123',
];

describe('routing', () => {
  it.each(PRIVATE_ROUTES)('sends a visitor from %s to login and remembers it', async (route) => {
    renderApp(route);
    await waitFor(() =>
      expect(currentLocation()).toEqual({ pathname: '/login', state: { from: route } }),
    );
  });

  it.each(PRIVATE_ROUTES)('opens %s with navigation when logged in', async (route) => {
    logIn();
    renderApp(route);
    expect(await screen.findByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    expect(currentLocation()).toMatchObject({ pathname: route });
    expect(screen.queryByText('Page not found')).not.toBeInTheDocument();
  });

  it.each(PUBLIC_ROUTES)('opens %s without logging in and without navigation', (route) => {
    renderApp(route);
    expect(currentLocation()).toMatchObject({ pathname: route });
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('shows the project navigation only inside a project', async () => {
    logIn();
    const { user } = renderApp('/projects/7/forms');
    const nav = await screen.findByRole('navigation', { name: 'Project' });
    expect(nav).toHaveTextContent('FormsFeedbackReviewsSettings');
    expect(screen.getByRole('link', { name: 'Forms' })).toHaveAttribute('aria-current', 'page');

    await user.click(screen.getByRole('link', { name: 'Dashboard' }));
    expect(screen.queryByRole('navigation', { name: 'Project' })).not.toBeInTheDocument();
  });

  it('sends the root address to the dashboard when logged in', async () => {
    logIn();
    renderApp('/');
    await waitFor(() => expect(currentLocation()).toMatchObject({ pathname: '/dashboard' }));
  });

  it('shows a page for unknown addresses', async () => {
    renderApp('/nope');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to FeedbackHub' })).toHaveAttribute('href', '/');
  });

  it('leaves a public page open when a saved session has expired', async () => {
    setTokens({ access_token: 'old', refresh_token: 'old' });
    const reject = () => HttpResponse.json({ detail: 'Expired', code: 'x' }, { status: 401 });
    server.use(http.get(apiUrl('/auth/me'), reject), http.post(apiUrl('/auth/refresh'), reject));
    renderApp('/f/abc123');
    await waitFor(() => expect(getAccessToken()).toBeNull());
    expect(currentLocation()).toMatchObject({ pathname: '/f/abc123' });
  });
});

describe('session', () => {
  it('logs in with form data and returns to the page that was wanted', async () => {
    let body = '';
    server.use(
      http.post(apiUrl('/auth/login'), async ({ request }) => {
        body = await request.text();
        return HttpResponse.json({ access_token: 'access', refresh_token: 'refresh' });
      }),
      http.get(apiUrl('/auth/me'), () => HttpResponse.json(testUser)),
    );
    const { user } = renderApp('/projects/7/feedback?status=new');
    await waitFor(() => expect(currentLocation()).toMatchObject({ pathname: '/login' }));
    await user.click(screen.getByRole('button', { name: 'probe login' }));
    await waitFor(() =>
      expect(currentLocation()).toMatchObject({ pathname: '/projects/7/feedback' }),
    );
    expect(body).toBe('username=ada%40example.com&password=secret-password');
  });

  it('logs out, keeps preferences, and does not remember the last page', async () => {
    logIn();
    localStorage.setItem('feedbackhub-color-mode', 'dark');
    let body: unknown;
    server.use(
      http.post(apiUrl('/auth/logout'), async ({ request }) => {
        body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user } = renderApp('/projects/7/forms');
    await user.click(await screen.findByRole('button', { name: 'Log out' }));
    await waitFor(() => expect(currentLocation()).toEqual({ pathname: '/login', state: null }));
    expect(body).toEqual({ refresh_token: 'refresh' });
    expect(getAccessToken()).toBeNull();
    expect(localStorage.getItem('feedbackhub-color-mode')).toBe('dark');
  });
});
