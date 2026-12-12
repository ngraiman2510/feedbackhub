import { QueryClient, QueryObserver, useQuery } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse, delay } from 'msw';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RetrySentimentButton } from '@/components/sentiment/RetrySentimentButton';
import { SentimentBadge } from '@/components/sentiment/SentimentBadge';
import { SentimentFilter } from '@/components/sentiment/SentimentFilter';
import { pendingSentimentInterval } from '@/hooks/useSentiment';
import { renderWithProviders } from '@/__tests__/renderWithProviders';
import { apiUrl, server } from '@/__tests__/server';
import type { Page, SentimentLabel, SentimentResult } from '@/types';

interface Fb { id: number; title: string; sentiment: SentimentResult | null }
const page = (...items: Fb[]): Page<Fb> => ({ items, total: items.length, page: 1, page_size: 20 });
const it1 = (id: number, status: SentimentResult['status']): Fb => ({ id, title: 't', sentiment: { status, label: null, score: null } });

describe('badge', () => {
  it.each([
    [{ status: 'completed', label: 'positive', score: 0.824 }, 'AI sentiment: Positive , score plus 0.82 on a scale from minus 1 to plus 1'],
    [{ status: 'completed', label: 'negative', score: -0.5 }, 'AI sentiment: Negative , score minus 0.5 on a scale from minus 1 to plus 1'],
    [{ status: 'completed', label: 'neutral', score: -0.001 }, 'AI sentiment: Neutral , score 0 on a scale from minus 1 to plus 1'],
    [{ status: 'completed', label: 'neutral', score: null }, 'AI sentiment: Neutral'],
    [{ status: 'pending', label: null, score: null }, 'AI is checking the sentiment'],
    [{ status: 'failed', label: null, score: null }, 'AI check failed, so there is no sentiment'],
  ] as [SentimentResult, string][])('%o', (s, want) => {
    const { container } = renderWithProviders(<main><SentimentBadge sentiment={s} /></main>);
    const m = container.querySelector('main')!;
    expect(m.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    m.querySelectorAll('[aria-hidden=true]').forEach((e) => e.remove());
    const norm = (x: string) => x.replace(/\s+/g, '').trim();
    expect(norm(m.textContent!)).toBe(norm(want));
  });
  it('null', () => {
    const { container } = renderWithProviders(<main><SentimentBadge sentiment={null} /></main>);
    expect(container.querySelector('main')).toBeEmptyDOMElement();
  });
});

it('filter', async () => {
  const spy = vi.fn();
  function H() { const [v, s] = useState<SentimentLabel | null>(null); return <SentimentFilter value={v} onChange={(x) => { spy(x); s(x); }} />; }
  const { user } = renderWithProviders(<H />);
  const sel = screen.getByRole('combobox', { name: 'Sentiment' });
  expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['All sentiment', 'Positive', 'Neutral', 'Negative']);
  await user.selectOptions(sel, 'negative'); expect(sel).toHaveValue('negative');
  await user.selectOptions(sel, ''); expect(spy.mock.calls).toEqual([['negative'], [null]]);
});

describe('retry', () => {
  function List({ fetcher }: { fetcher: () => Page<Fb> }) { useQuery({ queryKey: ['whatever', 9], queryFn: fetcher }); return <RetrySentimentButton projectId={7} />; }
  it.each([[3, '3 items queued'], [1, '1 item queued'], [0, 'Nothing to retry']])('queued %i', async (queued, title) => {
    const post = vi.fn(); const fetcher = vi.fn(() => page());
    server.use(http.post(apiUrl('/projects/7/sentiment/retry'), async () => { post(); await delay(60); return HttpResponse.json({ queued }, { status: 202 }); }));
    const { user } = renderWithProviders(<List fetcher={fetcher} />);
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
    const b = screen.getByRole('button', { name: 'Retry failed sentiment' });
    await user.click(b);
    await waitFor(() => expect(b).toBeDisabled()); expect(b).toHaveAccessibleName('Retrying sentiment');
    await user.click(b);
    expect((await screen.findAllByText(title)).length).toBeGreaterThan(0);
    expect(b).toBeEnabled(); expect(post).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  });
  it.each([
    [() => HttpResponse.json({ detail: 'Too many requests. Please try again later.', code: 'RATE_LIMITED' }, { status: 429 }), 'Too many requests. Please try again later.'],
    [() => new HttpResponse(null, { status: 429 }), 'Too many attempts. Wait a moment and try again.'],
    [() => HttpResponse.json({ detail: 'Project not found', code: 'NOT_FOUND' }, { status: 404 }), 'Project not found'],
    [() => HttpResponse.error(), 'Could not reach the server. Check your connection and try again.'],
  ])('error %#', async (res, msg) => {
    server.use(http.post(apiUrl('/projects/7/sentiment/retry'), res));
    const { user } = renderWithProviders(<RetrySentimentButton projectId={7} />);
    await user.click(screen.getByRole('button'));
    expect((await screen.findAllByText(msg)).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Retry failed sentiment' })).toBeEnabled();
  });
  it('still reports after leaving the page', async () => {
    server.use(http.post(apiUrl('/projects/7/sentiment/retry'), async () => { await delay(60); return HttpResponse.json({ queued: 42 }, { status: 202 }); }));
    function P() { const [on, set] = useState(true); return <>{on && <RetrySentimentButton projectId={7} />}<button onClick={() => set(false)}>leave</button></>; }
    const { user } = renderWithProviders(<P />);
    await user.click(screen.getByRole('button', { name: 'Retry failed sentiment' })); await user.click(screen.getByText('leave'));
    expect((await screen.findAllByText('42 items queued')).length).toBeGreaterThan(0);
  });
});

describe('interval with a real observer', () => {
  afterEach(() => vi.useRealTimers());
  const start = (get: () => Page<Fb> | Fb) => {
    vi.useFakeTimers();
    const qc = new QueryClient(); const times: number[] = []; const t0 = Date.now();
    const obs = new QueryObserver(qc, { queryKey: ['x'], queryFn: () => { times.push(Date.now() - t0); return get(); }, refetchInterval: pendingSentimentInterval });
    const stop = obs.subscribe(() => undefined);
    return { times, qc, stop };
  };
  it('polls every 5s, stops after a minute, and a newly pending item restarts it', async () => {
    let data = page(it1(1, 'pending'), it1(2, 'failed'));
    const { times, qc, stop } = start(() => data);
    await act(() => vi.advanceTimersByTimeAsync(300_000));
    expect(times.at(-1)).toBeLessThanOrEqual(60_000); expect(times.length).toBeGreaterThanOrEqual(12);
    const n = times.length; data = page(it1(1, 'pending'), it1(2, 'pending'));
    void qc.invalidateQueries(); await vi.advanceTimersByTimeAsync(12_000);
    expect(times.length).toBe(n + 3);
    data = page(it1(1, 'completed'), it1(2, 'completed'));
    await vi.advanceTimersByTimeAsync(60_000); expect(times.length).toBe(n + 4); stop();
  });
  it('single item; none pending', async () => {
    const a = start(() => it1(1, 'pending')); await vi.advanceTimersByTimeAsync(11_000); expect(a.times.length).toBe(3); a.stop();
    const b = start(() => page(it1(1, 'failed'), { id: 3, title: '', sentiment: null })); await vi.advanceTimersByTimeAsync(60_000); expect(b.times.length).toBe(1); b.stop();
  });
});

// type inference with the helper in place
export function useTyped(p: number) {
  const q = useQuery({ queryKey: ['a', p], queryFn: async () => page(), refetchInterval: pendingSentimentInterval });
  const title: string | undefined = q.data?.items[0]?.title;
  const d = useQuery({ queryKey: ['b', p], queryFn: async (): Promise<Fb> => it1(1, 'failed'), refetchInterval: pendingSentimentInterval });
  return [title, d.data?.title satisfies string | undefined];
}
