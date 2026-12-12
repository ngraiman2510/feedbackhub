import { screen, waitFor, within, fireEvent } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import DashboardPage from '@/pages/DashboardPage';
import SettingsPage from '@/pages/SettingsPage';
import { setTokens } from '@/lib/tokens';
import { setDefaultProjectId, getDefaultProjectId } from '@/lib/preferences';
import { getToday, getPresetRange, readRange, validateRange } from '@/components/analytics/dateRange';
import { renderWithProviders, testUser } from '@/__tests__/renderWithProviders';
import { apiUrl, server } from '@/__tests__/server';

const project = (id: number) => ({ id, name: `Project ${id}`, slug: `p${id}`, description: null, logo_url: null, is_public: false, created_at: '2026-01-01T00:00:00Z', updated_at: null });
const requests: URL[] = [];
interface Opts { projects?: number[]; total?: number; empty?: boolean; fail?: string[]; forms?: boolean; sentiment?: object; lookup?: number[] }
function mock({ projects = [3, 2, 1], total, empty = false, fail = [], forms = true, sentiment, lookup = [] }: Opts = {}) {
  requests.length = 0;
  setTokens({ access_token: 'a', refresh_token: 'r' });
  const n = empty ? 0 : 1;
  const reply = (name: string, body: (u: URL) => object) =>
    http.get(apiUrl(`/projects/:id/analytics/${name}`), ({ request }) => {
      const url = new URL(request.url); requests.push(url);
      if (fail.includes(name)) return HttpResponse.json({ detail: `${name} broke`, code: 'X' }, { status: 500 });
      return HttpResponse.json({ from: url.searchParams.get('from'), to: url.searchParams.get('to'), ...body(url) });
    });
  server.use(
    http.get(apiUrl('/auth/me'), () => HttpResponse.json(testUser)),
    http.get(apiUrl('/projects'), () => HttpResponse.json({ items: projects.map(project), total: total ?? projects.length, page: 1, page_size: 100 })),
    http.get(apiUrl('/projects/:id'), ({ params }) => lookup.includes(Number(params.id)) ? HttpResponse.json(project(Number(params.id))) : HttpResponse.json({ detail: 'Project not found', code: 'NOT_FOUND' }, { status: 404 })),
    reply('summary', () => ({ feedback_count: 42 * n, review_count: 7 * n, response_count: 50 * n, average_rating: empty ? null : 4.25, sentiment: sentiment ?? { positive: 6 * n, neutral: 3 * n, negative: n, pending: 2 * n, failed: 4 * n } })),
    reply('trends', (u) => ({ points: [{ date: u.searchParams.get('from'), feedback_count: 5 * n, positive: 2 * n, neutral: 0, negative: n }, { date: u.searchParams.get('to'), feedback_count: 2 * n, positive: 0, neutral: n, negative: 0 }] })),
    reply('categories', () => ({ items: [{ category: 'bug', count: 5 * n }, { category: 'feature', count: 2 * n }, { category: 'improvement', count: 0 }] })),
    reply('forms', () => ({ items: forms ? [{ form_id: 9, title: 'Exit survey', purpose: 'survey', response_count: 50 * n }] : [] })),
  );
}
const Loc = () => <output data-testid="loc">{useLocation().search}</output>;
const open = (route = '/dashboard') => renderWithProviders(<><DashboardPage /><Loc /></>, { route });
const lastRange = () => { const u = requests.at(-1)!; return [u.pathname.split('/')[4], u.searchParams.get('from'), u.searchParams.get('to')]; };

describe('dates', () => {
  it('validates', () => {
    const t = '2026-12-12';
    expect(getPresetRange(7, t)).toEqual({ from: '2026-12-06', to: t });
    expect(validateRange({ from: '2025-12-12', to: t }, t)).toEqual({});
    expect(validateRange({ from: '2025-12-11', to: t }, t).from).toMatch(/366 days or fewer.*367/);
    expect(validateRange({ from: '2026-12-13', to: t }, t).from).toMatch(/on or before/);
    expect(validateRange({ from: '2026-02-30', to: '2026-12-13' }, t)).toEqual({ from: expect.any(String), to: expect.stringMatching(/future/) });
    expect(readRange(new URLSearchParams('range=8'), t)).toMatchObject({ choice: 30, isInvalid: true });
    expect(readRange(new URLSearchParams('from=2026-01-01'), t)).toMatchObject({ choice: 30, isInvalid: true });
    expect(readRange(new URLSearchParams('from=2026-01-01&to=2026-01-01'), t)).toMatchObject({ choice: 'custom', isInvalid: false });
  });
});

describe('dashboard', () => {
  it('opens newest project for 30 days with one request per report', async () => {
    mock(); open();
    expect(await screen.findByText('4.3')).toBeInTheDocument();
    expect(await screen.findByLabelText('Project')).toHaveValue('3');
    const { from, to } = getPresetRange(30, getToday());
    expect(lastRange()).toEqual(['3', from, to]);
    expect(requests).toHaveLength(4);
    expect(screen.getByText(/2 items waiting/)).toBeInTheDocument();
    expect(screen.getByText(/4 items could not/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
  });
  it('shows tables and keeps choices in the URL', async () => {
    mock(); const { user } = open();
    await user.click(await screen.findByRole('button', { name: 'Show table: Categories' }));
    expect(within(screen.getByRole('table', { name: 'Feedback by category' })).getByRole('row', { name: 'Bug 5 71%' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show table: Responses per form' }));
    expect(screen.getByRole('link', { name: 'Exit survey' })).toHaveAttribute('href', '/forms/9/responses');
    await user.click(screen.getByRole('radio', { name: '7 days' }));
    await waitFor(() => expect(screen.getByTestId('loc')).toHaveTextContent('?project=3&range=7'));
    await user.selectOptions(screen.getByLabelText('Project'), '1');
    await waitFor(() => expect(screen.getByTestId('loc')).toHaveTextContent('?project=1&range=7'));
    await waitFor(() => expect(lastRange()[0]).toBe('1'));
  });
  it('checks custom dates before sending', async () => {
    mock(); const { user } = open();
    await screen.findByText('4.3');
    await user.click(screen.getByRole('radio', { name: 'Custom' }));
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2024-01-01' } });
    const before = requests.length;
    await user.click(screen.getByRole('button', { name: 'Apply dates' }));
    expect(await screen.findByText(/366 days or fewer/)).toBeInTheDocument();
    expect(screen.getByLabelText('From')).toBeInvalid();
    expect(requests).toHaveLength(before);
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-01-05' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-02-05' } });
    await user.click(screen.getByRole('button', { name: 'Apply dates' }));
    await waitFor(() => expect(lastRange()).toEqual(['3', '2026-01-05', '2026-02-05']));
    expect(screen.getByTestId('loc')).toHaveTextContent('?project=3&from=2026-01-05&to=2026-02-05');
    expect(screen.getByRole('radio', { name: 'Custom' })).toBeChecked();
  });
  it('uses the default, the link, and falls back', async () => {
    mock(); setDefaultProjectId(1, 2);
    const a = open(); expect(await screen.findByLabelText('Project')).toHaveValue('2'); a.unmount();
    const b = open('/dashboard?project=1'); expect(await screen.findByLabelText('Project')).toHaveValue('1'); b.unmount();
    const c = open('/dashboard?project=99&from=x'); expect(await screen.findByText(/project in this link.*Project 2 instead/)).toBeInTheDocument();
    expect(screen.getByText(/dates in this link/)).toBeInTheDocument(); c.unmount();
    setDefaultProjectId(1, 98);
    open(); expect(await screen.findByText(/default project is no longer.*Project 3 instead/)).toBeInTheDocument();
  });
  it('looks up a project beyond the first 100', async () => {
    mock({ total: 150, lookup: [77] });
    const a = open('/dashboard?project=77'); expect(await screen.findByLabelText('Project')).toHaveValue('77'); a.unmount();
    setDefaultProjectId(1, 77);
    open('/dashboard?project=78'); expect(await screen.findByText(/link.*Project 77 instead/)).toBeInTheDocument();
  });
  it('invites a first project', async () => {
    mock({ projects: [] }); open();
    expect(await screen.findByRole('link', { name: 'Create a project' })).toHaveAttribute('href', '/projects');
    expect(requests).toHaveLength(0);
  });
  it('explains how to start', async () => {
    mock({ empty: true, forms: false }); const { user } = open();
    expect(await screen.findByRole('heading', { name: 'Start collecting feedback' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Create a form' })).toHaveAttribute('href', '/projects/3/forms/new');
    await user.click(screen.getByRole('button', { name: 'Show the last 90 days' }));
    await waitFor(() => expect(screen.getByTestId('loc')).toHaveTextContent('range=90'));
  });
  it.each(['summary', 'trends', 'categories', 'forms'])('survives %s failing, and retries', async (name) => {
    mock({ fail: [name] }); const { user } = open();
    const alerts = await screen.findAllByRole('alert');
    expect(alerts).toHaveLength(name === 'summary' || name === 'trends' ? 2 : 1);
    if (name !== 'categories') expect(await screen.findByText(/Bug leads/)).toBeInTheDocument();
    if (name !== 'forms') expect(await screen.findByText('50 in total, from 1 form.')).toBeInTheDocument();
    mock(); await user.click(within(alerts[0]).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });
  it('refreshes while pending, then stops', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mock(); open(); await screen.findByText('4.3');
    const base = requests.length;
    await vi.advanceTimersByTimeAsync(5100);
    await waitFor(() => expect(requests.length).toBe(base + 4));
    mock({ sentiment: { positive: 9, neutral: 0, negative: 0, pending: 0, failed: 0 } });
    await vi.advanceTimersByTimeAsync(5100);
    await waitFor(() => expect(requests.length).toBe(4));
    await screen.findByText(/100% positive/);
    await vi.advanceTimersByTimeAsync(20000);
    expect(requests.length).toBe(4);
    vi.useRealTimers();
  });
});

describe('settings', () => {
  it('saves both choices', async () => {
    mock(); const { user } = renderWithProviders(<SettingsPage />);
    await user.click(await screen.findByRole('radio', { name: /Dark/ }));
    expect(document.documentElement).toHaveClass('dark');
    expect(localStorage.getItem('feedbackhub-color-mode')).toBe('dark');
    await user.selectOptions(await screen.findByLabelText('Open the dashboard with'), '2');
    expect(getDefaultProjectId(1)).toBe(2); expect(getDefaultProjectId(5)).toBeNull();
    expect(screen.getByText('Saved in this browser.')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Open the dashboard with'), '');
    expect(getDefaultProjectId(1)).toBeNull();
  });
  it('handles a lost project', async () => {
    mock(); setDefaultProjectId(1, 98); const { user } = renderWithProviders(<SettingsPage />);
    await user.click(await screen.findByRole('button', { name: 'Keep the newest project' }));
    expect(getDefaultProjectId(1)).toBeNull();
    expect(screen.queryByText(/no longer available/)).not.toBeInTheDocument();
  });
  it('handles no projects', async () => {
    mock({ projects: [] }); renderWithProviders(<SettingsPage />);
    expect(await screen.findByRole('link', { name: /first project/ })).toBeInTheDocument();
  });
});
void delay;
