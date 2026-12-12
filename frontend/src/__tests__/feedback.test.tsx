import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { useLocation, Routes, Route } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import FeedbackDetailPage from '@/pages/FeedbackDetailPage';
import FeedbackInboxPage from '@/pages/FeedbackInboxPage';
import ReviewsPage from '@/pages/ReviewsPage';
import { renderWithProviders } from '@/__tests__/renderWithProviders';
import { apiUrl, server } from '@/__tests__/server';

const fb = (o: object = {}) => ({ id: 5, project_id: 7, title: 'Dark mode', description: 'a\nb', category: 'feature', status: 'new',
  tags: ['ui'], submitter_name: null, submitter_email: 'x?bcc=y@e.com', merged_into_id: null, merged_count: 0,
  sentiment: { status: 'completed', label: 'positive', score: 0.5 }, created_at: '2026-12-01T10:00:00Z', updated_at: null, ...o });
const det = (o: object = {}) => ({ ...fb(), merged_items: [], ...o });
const pg = (items: unknown[], total = items.length) => HttpResponse.json({ items, total, page: 1, page_size: 20 });
const project = { id: 7, name: 'P', slug: 'p', description: null, logo_url: null, is_public: true, created_at: '2026-12-01T10:00:00Z', updated_at: null };
const Loc = () => { const l = useLocation(); return <output data-testid="loc">{l.pathname + l.search}</output>; };
const loc = () => screen.getByTestId('loc').textContent;
const app = (route: string) => renderWithProviders(<><Routes>
  <Route path="/projects/:projectId/feedback" element={<FeedbackInboxPage />} />
  <Route path="/feedback/:feedbackId" element={<FeedbackDetailPage />} />
  <Route path="/projects/:projectId/reviews" element={<ReviewsPage />} />
</Routes><Loc /></>, { route });

describe('inbox', () => {
  it('sends URL filters, debounces search, resets page, filters by tag', async () => {
    const calls: string[] = [];
    server.use(http.get(apiUrl('/projects/7/feedback'), ({ request }) => { calls.push(new URL(request.url).search); return pg([fb()], 60); }));
    const { user } = app('/projects/7/feedback?page=2&status=new&category=bogus');
    await screen.findByText('Dark mode');
    expect(calls[0]).toBe('?status=new&page=2&page_size=20');
    await user.type(screen.getByLabelText('Search'), 'abc');
    await waitFor(() => expect(loc()).toContain('search=abc'));
    expect(loc()).not.toContain('page=');
    await waitFor(() => expect(calls).toHaveLength(2));
    await user.click(await screen.findByRole('button', { name: 'Filter by tag: ui' }));
    await waitFor(() => expect(loc()).toContain('tag=ui'));
    expect(screen.getByLabelText('Tag')).toHaveValue('ui');
    await user.selectOptions(screen.getByLabelText('Sentiment'), 'negative');
    await waitFor(() => expect(calls.at(-1)).toBe('?search=abc&status=new&tag=ui&sentiment=negative&page=1&page_size=20'));
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(loc()).toBe('/projects/7/feedback'));
    expect(screen.getByLabelText('Search')).toHaveValue('');
    await user.click(await screen.findByRole('link', { name: 'Dark mode' }));
  });
  it('has two empty states, not found, and page repair', async () => {
    server.use(http.get(apiUrl('/projects/7/feedback'), () => pg([])));
    const a = app('/projects/7/feedback');
    expect(await screen.findByText('No feedback yet')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Create a form' })).toHaveAttribute('href', '/projects/7/forms/new');
    a.unmount();
    const b = app('/projects/7/feedback?tag=zz');
    expect(await screen.findByText('No feedback matches')).toBeInTheDocument();
    b.unmount();
    server.use(http.get(apiUrl('/projects/7/feedback'), ({ request }) => new URL(request.url).searchParams.get('page') === '1' ? pg([fb()], 1) : pg([], 1)));
    const c = app('/projects/7/feedback?page=4');
    await screen.findByText('Dark mode'); expect(loc()).toContain('page=1'); c.unmount();
    server.use(http.get(apiUrl('/projects/7/feedback'), () => HttpResponse.json({ detail: 'x', code: 'NOT_FOUND' }, { status: 404 })));
    app('/projects/7/feedback'); await screen.findByText('Project not found');
  });
  it('adds feedback, keeping a half-typed tag', async () => {
    let body: unknown;
    server.use(http.get(apiUrl('/projects/7/feedback'), () => pg([fb({ sentiment: { status: 'failed', label: null, score: null } })])),
      http.post(apiUrl('/projects/7/feedback'), async ({ request }) => { body = await request.json(); return HttpResponse.json(fb(), { status: 201 }); }));
    const { user } = app('/projects/7/feedback');
    await screen.findByRole('button', { name: /retry failed/i });
    await user.click(screen.getByRole('button', { name: 'Add feedback' }));
    const d = within(await screen.findByRole('dialog'));
    await user.click(d.getByRole('button', { name: 'Add feedback' }));
    expect(d.getByText('Enter a title.')).toBeInTheDocument();
    await user.type(d.getByRole('textbox', { name: /Title/ }), ' Hi ');
    await user.type(d.getByRole('textbox', { name: /Tags/ }), 'one,ONE,two');
    await user.click(d.getByRole('button', { name: 'Add feedback' }));
    await waitFor(() => expect(body).toEqual({ title: 'Hi', category: 'feature', status: 'new', tags: ['one', 'two'] }));
    await waitFor(() => expect(document.querySelector('[role=dialog]')?.getAttribute('data-state') ?? 'closed').toBe('closed'));
  });
});
describe('detail', () => {
  it('saves status, reverts on failure, shows server tag spelling, edits only changes', async () => {
    const puts: unknown[] = []; let item = det(); let fail = false;
    server.use(http.get(apiUrl('/feedback/5'), () => HttpResponse.json(item)),
      http.put(apiUrl('/feedback/5'), async ({ request }) => { const b = await request.json() as Record<string, unknown>; puts.push(b);
        if (fail) return HttpResponse.json({ detail: 'Nope', code: 'X' }, { status: 400 });
        item = det({ ...item, ...b, ...(b.tags ? { tags: ['Billing', 'ui'] } : {}) }); return HttpResponse.json(item); }));
    const { user } = app('/feedback/5');
    await user.selectOptions(await screen.findByLabelText('Status'), 'planned');
    await screen.findByText('Status changed to Planned');
    await user.type(screen.getByRole('textbox', { name: /Tags/ }), 'billing{Enter}');
    await screen.findByRole('link', { name: 'Billing' });
    expect(puts).toEqual([{ status: 'planned' }, { tags: ['ui', 'billing'] }]);
    expect(screen.getByRole('link', { name: 'x?bcc=y@e.com' })).toHaveAttribute('href', 'mailto:x%3Fbcc%3Dy@e.com');
    fail = true; await user.selectOptions(screen.getByLabelText('Category'), 'bug');
    await screen.findByText('Nope'); await waitFor(() => expect(screen.getByLabelText('Category')).toHaveValue('feature'));
    fail = false; await user.click(screen.getByRole('button', { name: 'Edit' }));
    const t = screen.getByRole('textbox', { name: /Title/ }); await user.clear(t); await user.type(t, 'New');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByRole('heading', { name: 'New', level: 1 }); expect(puts.at(-1)).toEqual({ title: 'New' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Edit' })).toHaveFocus());
  });
  it('merges without offering itself, then opens the target', async () => {
    let body: unknown;
    const target = det({ id: 9, title: 'Target', merged_count: 1, merged_items: [{ id: 5, title: 'Dark mode', created_at: '2026-12-01T10:00:00Z' }] });
    server.use(http.get(apiUrl('/feedback/5'), () => HttpResponse.json(det({ merged_count: 2 }))), http.get(apiUrl('/feedback/9'), () => HttpResponse.json(target)),
      http.get(apiUrl('/projects/7/feedback'), () => pg([fb(), fb({ id: 9, title: 'Target' })])),
      http.post(apiUrl('/feedback/5/merge'), async ({ request }) => { body = await request.json(); return HttpResponse.json(target); }));
    const { user } = app('/feedback/5');
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await screen.findByText(/return to the inbox/);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(document.querySelector('[role=alertdialog]')).toHaveAttribute('data-state', 'closed'));
    await user.click(screen.getByRole('button', { name: 'Merge' }));
    const d = within(await screen.findByRole('dialog'));
    const radio = await d.findByRole('radio'); expect(d.getAllByRole('radio')).toHaveLength(1);
    expect(d.getByRole('button', { name: 'Merge' })).toBeDisabled();
    fireEvent.click(radio); await waitFor(() => expect(d.getByRole('button', { name: 'Merge' })).toBeEnabled());
    await user.click(d.getByRole('button', { name: 'Merge' }));
    await waitFor(() => expect(loc()).toBe('/feedback/9')); expect(body).toEqual({ target_id: 9 });
    await screen.findByText('Merged into this item');
  });
  it('locks a merged item and handles a missing one', async () => {
    server.use(http.get(apiUrl('/feedback/5'), () => HttpResponse.json(det({ merged_into_id: 9 }))), http.get(apiUrl('/feedback/9'), () => HttpResponse.json(det({ id: 9, title: 'Target' }))));
    const a = app('/feedback/5');
    expect(await screen.findByRole('link', { name: 'Target' })).toHaveAttribute('href', '/feedback/9');
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull(); expect(screen.queryByRole('button', { name: 'Merge' })).toBeNull(); expect(screen.queryByRole('combobox')).toBeNull();
    a.unmount(); app('/feedback/abc'); await screen.findByText('Feedback not found');
  });
});
describe('reviews', () => {
  it('moderates out of a filtered list, then deletes', async () => {
    let items = [1, 2].map((id) => ({ id, project_id: 7, rating: 4, comment: 'ok', reviewer_name: `R${id}`, status: 'pending', sentiment: null, created_at: '2026-12-01T10:00:00Z' }));
    const calls: string[] = []; let body: unknown;
    server.use(http.get(apiUrl('/projects/7'), () => HttpResponse.json(project)),
      http.get(apiUrl('/projects/7/reviews'), ({ request }) => { calls.push(new URL(request.url).search); return pg(items); }),
      http.put(apiUrl('/reviews/1/status'), async ({ request }) => { body = await request.json(); const r = items[0]; items = items.slice(1); return HttpResponse.json({ ...r, status: 'approved' }); }),
      http.delete(apiUrl('/reviews/2'), () => { items = []; return new HttpResponse(null, { status: 204 }); }));
    const { user } = app('/projects/7/reviews?status=pending&rating=4');
    await user.click(await screen.findByRole('button', { name: 'Approve review from R1' }));
    await screen.findByText('Review approved'); expect(body).toEqual({ status: 'approved' });
    expect(calls[0]).toBe('?status=pending&rating=4&page=1&page_size=20');
    expect(screen.queryByText('R1')).toBeNull();
    expect(screen.getAllByRole('img', { name: 'Rated 4 out of 5 stars' })).toHaveLength(1);
    await waitFor(() => expect(screen.getByText('1 review')).toHaveFocus());
    await user.click(screen.getByRole('button', { name: 'Delete review from R2' }));
    await user.click(await screen.findByRole('button', { name: 'Delete review' }));
    await screen.findByText('No reviews match');
  });
});
