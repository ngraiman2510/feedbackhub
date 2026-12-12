import { StrictMode, useEffect } from 'react';
import { QueryClient } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse, delay } from 'msw';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/App';
import { AppProviders } from '@/components/AppProviders';
import { getAccessToken, setTokens } from '@/lib/tokens';
import { getReturnTo, saveReturnTo } from '@/lib/returnTo';
import * as authService from '@/services/authService';
import { testUser } from '@/__tests__/renderWithProviders';
import { apiUrl, server } from '@/__tests__/server';

const fail = (status: number, detail: unknown, code = 'X') => () => HttpResponse.json({ detail, code }, { status });
const tokens = { access_token: 'new', refresh_token: 'new-r', token_type: 'bearer' };
const navRef: { current: ReturnType<typeof useNavigate> | null } = { current: null };
function Probe() { const navigate = useNavigate(); useEffect(() => { navRef.current = navigate; }); const l = useLocation(); return <output data-testid="loc">{JSON.stringify(l)}</output>; }
const loc = () => JSON.parse(screen.getByTestId('loc').textContent!);
function open(route: string | { pathname: string; state: unknown }) {
  render(<StrictMode><AppProviders queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[route]}><AppRoutes /><Probe /></MemoryRouter></AppProviders></StrictMode>);
  return userEvent.setup();
}
const me = (u = testUser) => http.get(apiUrl('/auth/me'), () => HttpResponse.json(u));
const pw = (name = 'Password') => screen.getByLabelText(new RegExp(`^${name}`));

describe('login', () => {
  it('validates, focuses, logs in and returns', async () => {
    const bodies: string[] = [];
    server.use(me(), http.post(apiUrl('/auth/login'), async ({ request }) => { bodies.push(await request.text()); return bodies.length === 1 ? fail(401, 'Incorrect email or password')() : HttpResponse.json(tokens); }));
    const u = open({ pathname: '/login', state: { from: '/profile' } });
    await u.click(await screen.findByRole('button', { name: 'Log in' }));
    const email = screen.getByRole('textbox', { name: /Email/ });
    expect(email).toHaveFocus(); expect(email).toBeInvalid();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(email).toHaveAttribute('autocomplete', 'username');
    expect(pw()).toHaveAttribute('autocomplete', 'current-password');
    await u.type(email, ' ada@example.com '); await u.type(pw(), 'secret-password');
    await u.click(screen.getByRole('button', { name: 'Show password' }));
    expect(pw()).toHaveAttribute('type', 'text');
    await u.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password');
    await u.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByRole('heading', { name: 'Profile' })).toBeInTheDocument();
    expect(bodies[1]).toBe('username=ada%40example.com&password=secret-password');
  });
  it('keeps the return page between login and register', async () => {
    const u = open({ pathname: '/login', state: { from: '/projects/7/forms' } });
    await u.click(await screen.findByRole('link', { name: 'Create an account' }));
    await waitFor(() => expect(loc()).toMatchObject({ pathname: '/register', state: { from: '/projects/7/forms' } }));
  });
});

describe('register', () => {
  const fill = async (u: ReturnType<typeof userEvent.setup>, password: string) => {
    await u.clear(screen.getByRole('textbox', { name: /Email/ })); await u.type(screen.getByRole('textbox', { name: /Email/ }), 'ada@example.com');
    await u.clear(pw()); await u.type(pw(), password); await u.click(screen.getByRole('button', { name: 'Create account' }));
  };
  it('checks length in characters and bytes, handles 409 and success', async () => {
    const bodies: unknown[] = [];
    server.use(me(), http.post(apiUrl('/auth/register'), async ({ request }) => { bodies.push(await request.json()); return bodies.length === 1 ? fail(409, 'taken')() : HttpResponse.json(testUser, { status: 201 }); }), http.post(apiUrl('/auth/login'), () => HttpResponse.json(tokens)));
    const u = open('/register'); await screen.findByRole('button', { name: 'Create account' });
    await fill(u, 'short12'); expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument(); expect(pw()).toHaveFocus();
    await fill(u, 'é'.repeat(37)); expect(screen.getByText(/too long/)).toBeInTheDocument();
    expect(bodies).toHaveLength(0);
    await fill(u, 'é'.repeat(36));
    const alert = await screen.findByRole('alert'); expect(alert).toHaveTextContent('already exists'); expect(within(alert).getByRole('link')).toHaveAttribute('href', '/login');
    await u.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(loc().pathname).toBe('/dashboard'));
    expect(bodies[1]).toEqual({ email: 'ada@example.com', password: 'é'.repeat(36) });
  });
  it('says the account exists if only the login failed', async () => {
    server.use(http.post(apiUrl('/auth/register'), () => HttpResponse.json(testUser, { status: 201 })), http.post(apiUrl('/auth/login'), fail(429, 'slow')));
    const u = open('/register'); await screen.findByRole('button', { name: 'Create account' }); await fill(u, 'long-enough');
    expect(await screen.findByRole('alert')).toHaveTextContent('Your account is ready');
  });
});

describe('google', () => {
  it('explains 503', async () => {
    server.use(http.get(apiUrl('/auth/google'), fail(503, 'nope', 'GOOGLE_NOT_CONFIGURED')));
    const u = open('/login'); await u.click(await screen.findByRole('button', { name: 'Continue with Google' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('not set up');
  });
  it('saves the return page, leaves, and recovers after Back', async () => {
    const go = vi.spyOn(authService, 'openExternalPage').mockImplementation(() => undefined);
    server.use(http.get(apiUrl('/auth/google'), () => HttpResponse.json({ authorization_url: 'https://accounts.google.test/x' })));
    const u = open({ pathname: '/login', state: { from: '/projects' } });
    await u.click(await screen.findByRole('button', { name: 'Continue with Google' }));
    await waitFor(() => expect(sessionStorage.getItem('feedbackhub-return-to')).toBe('/projects'));
    expect(screen.getByRole('button', { name: /Opening Google/ })).toBeDisabled();
    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
    expect(await screen.findByRole('button', { name: 'Continue with Google' })).toBeEnabled();
    void go;
  });
  it('exchanges once in StrictMode, cleans the address, and beats a slow old session', async () => {
    setTokens({ access_token: 'old', refresh_token: 'old-r' }); saveReturnTo('/profile');
    let calls = 0; let query = '';
    server.use(http.get(apiUrl('/auth/me'), async ({ request }) => {
      if (request.headers.get('Authorization') === 'Bearer old') { await delay(300); return HttpResponse.json({ ...testUser, email: 'old@example.com' }); }
      return HttpResponse.json(testUser); }),
      http.get(apiUrl('/auth/google/callback'), async ({ request }) => { calls++; query = new URL(request.url).search; await delay(50); return HttpResponse.json(tokens); }));
    open('/auth/callback?code=a%2Fb&state=s');
    await waitFor(() => expect(loc()).toMatchObject({ pathname: '/auth/callback', search: '' }));
    expect(await screen.findByRole('heading', { name: 'Profile' })).toBeInTheDocument();
    await delay(400);
    expect(calls).toBe(1); expect(new URLSearchParams(query).get('code')).toBe('a/b');
    expect(screen.queryByText('old@example.com')).toBeNull(); expect(screen.getByText('ada@example.com')).toBeInTheDocument();
  });
  it.each([['?error=access_denied&state=s', 'Google login was cancelled'], ['', 'Google login did not finish'], ['?code=a&state=b', 'Google login did not work']])('offers login after %s', async (q, title) => {
    saveReturnTo('/projects'); server.use(http.get(apiUrl('/auth/google/callback'), fail(400, 'x', 'OAUTH_FAILED')));
    const u = open(`/auth/callback${q}`);
    expect(await screen.findByRole('heading', { name: title })).toHaveFocus(); expect(loc().search).toBe('');
    await u.click(screen.getByRole('link', { name: 'Back to login' }));
    expect(loc()).toMatchObject({ pathname: '/login', state: { from: '/projects' } });
  });
});

describe('password reset', () => {
  it('shows the same result, and explains 429', async () => {
    let n = 0; server.use(http.post(apiUrl('/auth/forgot-password'), () => (++n === 1 ? fail(429, 'Too many requests.', 'RATE_LIMITED')() : HttpResponse.json({ message: 'ok' }, { status: 202 }))));
    const u = open('/forgot-password'); await u.type(await screen.findByRole('textbox', { name: /Email/ }), 'x@example.com');
    await u.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Wait an hour');
    await u.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByRole('heading', { name: 'Check your inbox' })).toHaveFocus();
  });
  it('resets while logged in, ends that session, and confirms', async () => {
    setTokens({ access_token: 'old', refresh_token: 'old-r' });
    const body = vi.fn(); const out = vi.fn();
    server.use(me(), http.post(apiUrl('/auth/reset-password'), async ({ request }) => { body(await request.json()); return new HttpResponse(null, { status: 204 }); }),
      http.post(apiUrl('/auth/logout'), async ({ request }) => { out(await request.json()); return new HttpResponse(null, { status: 204 }); }));
    const u = open('/reset-password#token=tok-1_x'); await screen.findByRole('button', { name: 'Save new password' });
    await waitFor(() => expect(loc().hash).toBe(''));
    await u.type(pw('New password'), 'new-password'); await u.type(pw('Confirm new password'), 'different');
    await u.click(screen.getByRole('button', { name: 'Save new password' }));
    expect(screen.getByText('The two passwords are different.')).toBeInTheDocument(); expect(pw('Confirm new password')).toHaveFocus(); expect(body).not.toHaveBeenCalled();
    await u.clear(pw('Confirm new password')); await u.type(pw('Confirm new password'), 'new-password');
    await u.click(screen.getByRole('button', { name: 'Save new password' }));
    expect(await screen.findByText(/Your password has been changed/)).toBeInTheDocument();
    expect(body).toHaveBeenCalledWith({ token: 'tok-1_x', password: 'new-password' }); expect(out).toHaveBeenCalledWith({ refresh_token: 'old-r' });
    expect(getAccessToken()).toBeNull(); expect(loc().pathname).toBe('/login');
  });
  it('handles a used link, then a new one in the same tab', async () => {
    server.use(http.post(apiUrl('/auth/reset-password'), fail(400, 'bad', 'INVALID_RESET_TOKEN')));
    const u = open('/reset-password#token=one'); await screen.findByRole('button', { name: 'Save new password' });
    await u.type(pw('New password'), 'new-password'); await u.type(pw('Confirm new password'), 'new-password'); await u.click(screen.getByRole('button', { name: 'Save new password' }));
    expect(await screen.findByRole('heading', { name: 'This link no longer works' })).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Get a new link' })).toHaveAttribute('href', '/forgot-password');
    void navRef.current?.('/reset-password#token=two');
    await waitFor(() => expect(pw('New password')).toHaveValue('')); await waitFor(() => expect(loc().hash).toBe(''));
  });
  it('needs a token', async () => { open('/reset-password'); expect(await screen.findByRole('heading', { name: 'Open the link from your email' })).toBeInTheDocument(); });
});

describe('profile', () => {
  it('saves and clears the name', async () => {
    setTokens(tokens); let current = { ...testUser, oauth_provider: 'google' as string | null }; const body = vi.fn();
    server.use(http.get(apiUrl('/auth/me'), () => HttpResponse.json(current)), http.put(apiUrl('/auth/me'), async ({ request }) => { const b = await request.json() as { full_name: string | null }; body(b); current = { ...current, ...b }; return HttpResponse.json(current); }));
    const u = open('/profile'); const name = await screen.findByRole('textbox', { name: 'Full name' });
    expect(screen.getByText('Google')).toBeInTheDocument();
    await u.clear(name); await u.type(name, ' Grace '); await u.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Your profile is saved')).toBeInTheDocument(); expect(name).toHaveValue('Grace');
    expect(await screen.findAllByText('Grace')).not.toHaveLength(0);
    await u.clear(name); await u.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(body).toHaveBeenLastCalledWith({ full_name: null }));
  });
});

it('rejects a path that normalizes to another site', () => expect(getReturnTo({ from: '/.//evil.test' })).toBe('/dashboard'));
