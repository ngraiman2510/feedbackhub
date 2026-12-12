import { screen, waitFor, fireEvent, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, expect, it } from 'vitest';
import { AppRoutes } from '@/App';
import { setTokens } from '@/lib/tokens';
import { renderWithProviders, testUser } from '@/__tests__/renderWithProviders';
import { apiUrl, server } from '@/__tests__/server';

const P = { id: 7, name: 'Acme  Notes', slug: 'acme', description: '<b>hi</b>', logo_url: null, is_public: true, created_at: '2026-01-01T00:00:00Z', updated_at: null };
const page = (items: unknown[], total = items.length) => ({ items, total, page: 1, page_size: 12 });
const login = () => { setTokens({ access_token: 'a', refresh_token: 'r' }); server.use(http.get(apiUrl('/auth/me'), () => HttpResponse.json(testUser))); };
const nf = () => HttpResponse.json({ detail: 'Project not found', code: 'NOT_FOUND' }, { status: 404 });
const go = (route: string) => renderWithProviders(<AppRoutes />, { route });
const T = { timeout: 5000 };
beforeEach(() => server.use(http.get(apiUrl('/projects/7/forms'), () => HttpResponse.json(page([])))));

it('empty -> create -> 422 -> success', async () => {
  login(); const bodies: unknown[] = []; let n = 0;
  server.use(http.get(apiUrl('/projects'), () => HttpResponse.json(page([]))),
    http.post(apiUrl('/projects'), async ({ request }) => { bodies.push(await request.json()); n++;
      return n === 1 ? HttpResponse.json({ detail: [{ loc: ['body', 'logo_url'], msg: 'bad logo', type: 'x' }] }, { status: 422 }) : HttpResponse.json(P, { status: 201 }); }));
  const { user } = go('/projects');
  await user.click(await screen.findByRole('button', { name: 'Create your first project' }, T));
  const d = await screen.findByRole('dialog', { name: 'New project' });
  await user.click(within(d).getByRole('button', { name: 'Create project' }));
  expect(await within(d).findByText('Enter a name for the project.')).toBeInTheDocument();
  expect(within(d).getByLabelText(/^Name/)).toHaveFocus();
  await user.type(within(d).getByLabelText(/^Name/), ' Acme ');
  await user.type(within(d).getByLabelText('Logo address'), 'javascript:alert(1)');
  await user.click(within(d).getByRole('button', { name: 'Create project' }));
  expect(within(d).getByLabelText('Logo address')).toBeInvalid();
  expect(bodies).toHaveLength(0);
  await user.clear(within(d).getByLabelText('Logo address'));
  await user.click(within(d).getByRole('button', { name: 'Create project' }));
  expect(await within(d).findByText('bad logo')).toBeInTheDocument();
  await user.click(within(d).getByRole('button', { name: 'Create project' }));
  expect(await screen.findByRole('navigation', { name: 'Project' }, T)).toBeInTheDocument();
  expect(bodies[1]).toEqual({ name: 'Acme', description: null, logo_url: null, is_public: false });
});

it('cards, pagination, plain text', async () => {
  login(); const pages: (string | null)[] = [];
  server.use(http.get(apiUrl('/projects'), ({ request }) => { const p = new URL(request.url).searchParams.get('page'); pages.push(p); return HttpResponse.json(p === '9' ? page([], 13) : page([P], 13)); }));
  const { user } = go('/projects?page=9');
  for (const s of ['Forms', 'Feedback', 'Reviews', 'Settings'])
    expect(await screen.findByRole('link', { name: `${s} for Acme Notes` }, T)).toHaveAttribute('href', `/projects/7/${s.toLowerCase()}`);
  expect(pages).toEqual(['9', '2']);
  expect(screen.getByText('<b>hi</b>')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Previous page' }));
  await waitFor(() => expect(pages.at(-1)).toBe('1'));
});

it('list error retries', async () => {
  login(); let ok = false;
  server.use(http.get(apiUrl('/projects'), () => ok ? HttpResponse.json(page([P])) : HttpResponse.json({ detail: 'Boom', code: 'X' }, { status: 400 })));
  const { user } = go('/projects');
  expect(await screen.findByText('Boom', {}, T)).toBeInTheDocument(); ok = true;
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('link', { name: 'Acme Notes' })).toBeInTheDocument();
});

it('settings: slug rules, 409, save refreshes, copy, delete', async () => {
  login(); const bodies: unknown[] = []; let deleted = false; let gets = 0;
  server.use(http.get(apiUrl('/projects/7'), () => { gets++; return HttpResponse.json(P); }),
    http.get(apiUrl('/projects'), () => HttpResponse.json(page([]))),
    http.delete(apiUrl('/projects/7'), () => { deleted = true; return new HttpResponse(null, { status: 204 }); }),
    http.put(apiUrl('/projects/7'), async ({ request }) => { const b = await request.json() as Record<string, unknown>; bodies.push(b);
      return b.slug === 'taken' ? HttpResponse.json({ detail: 'That link is already taken.', code: 'CONFLICT' }, { status: 409 })
        : HttpResponse.json({ ...P, ...b, logo_url: 'https://x.test/' }); }));
  const { user } = go('/projects/7/settings');
  const slug = await screen.findByLabelText(/^Page address/, {}, T);
  expect(screen.getByLabelText('Public page link')).toHaveValue('http://localhost:3000/p/acme');
  await user.click(screen.getByRole('button', { name: 'Copy link' }));
  expect(await screen.findByText('Link copied')).toBeInTheDocument();
  expect(await navigator.clipboard.readText()).toBe('http://localhost:3000/p/acme');
  expect(screen.queryByText(/will stop working/)).toBeNull();
  for (const bad of ['a--b', '-a', 'a b', 'é']) {
    await user.clear(slug); await user.type(slug, bad);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByText(/single hyphens between/)).toBeInTheDocument();
  }
  expect(screen.getByText(/will stop working/)).toBeInTheDocument();
  expect(bodies).toHaveLength(0);
  await user.clear(slug); await user.type(slug, 'Taken');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(await screen.findByText('That link is already taken.')).toBeInTheDocument();
  await user.clear(slug); await user.type(slug, 'new-1');
  await user.clear(screen.getByLabelText('Description'));
  await user.type(screen.getByLabelText('Logo address'), 'https://X.test');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(await screen.findByText('Changes saved')).toBeInTheDocument();
  expect(bodies[1]).toEqual({ slug: 'new-1', description: null, logo_url: 'https://X.test' });
  await waitFor(() => expect(screen.getByLabelText('Logo address')).toHaveValue('https://x.test/'));
  expect(screen.getByLabelText('Public page link')).toHaveValue('http://localhost:3000/p/new-1');
  await user.click(screen.getByRole('button', { name: 'Delete project' }));
  const d = await screen.findByRole('alertdialog');
  const confirm = within(d).getByRole('button', { name: 'Delete project' });
  expect(confirm).toBeDisabled();
  await user.type(within(d).getByLabelText('Project name'), 'Acme Notes');
  await user.click(confirm);
  expect(await screen.findByRole('button', { name: 'Create your first project' }, T)).toBeInTheDocument();
  expect(deleted).toBe(true); expect(gets).toBe(1);
}, 20000);

it('settings not found', async () => {
  login(); server.use(http.get(apiUrl('/projects/7'), nf)); go('/projects/7/settings');
  expect(await screen.findByRole('heading', { name: 'Project not found' }, T)).toBeInTheDocument();
});

it('public page logged out', async () => {
  server.use(http.get(apiUrl('/public/projects/acme'), ({ request }) => { expect(request.headers.get('Authorization')).toBeNull();
    return HttpResponse.json({ name: 'Acme', slug: 'acme', description: '<script>x</script>', logo_url: 'https://x.test/l.png',
      forms: [{ title: 'Ideas', description: null, slug: 'abc', purpose: 'feedback' }],
      reviews: [{ id: 1, rating: 4, comment: '<img src=x>', reviewer_name: null, created_at: '2026-01-01T00:00:00Z' }] }); }));
  const { container } = go('/p/acme');
  expect(await screen.findByRole('heading', { level: 1, name: 'Acme' }, T)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Ideas/ })).toHaveAttribute('href', '/f/abc');
  expect(screen.getByRole('img', { name: 'Rated 4 out of 5 stars' })).toBeInTheDocument();
  expect(screen.getByText('<img src=x>')).toBeInTheDocument();
  const img = container.querySelector('img')!; fireEvent.error(img);
  expect(container.querySelector('img')).toBeNull(); expect(screen.getByText('A')).toBeInTheDocument();
  await waitFor(() => expect(document.title).toBe('Acme | FeedbackHub'));
});

it('public not found', async () => {
  server.use(http.get(apiUrl('/public/projects/nope'), nf)); go('/p/nope');
  expect(await screen.findByRole('heading', { name: "This page isn't available" }, T)).toBeInTheDocument();
});
