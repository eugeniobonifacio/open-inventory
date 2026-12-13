import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ItemSummary } from '@open-inventory/shared';
import { Catalog } from './Catalog';

const TOTAL = 260;
const item = (i: number): ItemSummary => ({
  id: i + 1,
  name: `Part ${String(i).padStart(3, '0')}`,
  sku: null,
  unit: 'pcs',
  parameters: {},
  category: null,
  location: null,
  coverUrl: null,
  stock: 0,
  lowStock: false,
  tags: [],
});

/** IntersectionObserver stand-in: lets the test "scroll" the sentinel into view. */
const observers = new Set<{ cb: IntersectionObserverCallback; el?: Element }>();
class FakeObserver {
  entry: { cb: IntersectionObserverCallback; el?: Element };
  constructor(cb: IntersectionObserverCallback) {
    this.entry = { cb };
    observers.add(this.entry);
  }
  observe(el: Element) {
    this.entry.el = el;
  }
  disconnect() {
    observers.delete(this.entry);
  }
}
const scrollToBottom = () =>
  act(() => {
    for (const o of observers)
      o.cb(
        [{ isIntersecting: true, target: o.el } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
  });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  observers.clear();
});

describe('Catalog paging', () => {
  it('loads pages of 50 with offsets as the end of the list comes into view', async () => {
    const requests: string[] = [];
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const u = new URL(url, 'http://x');
        if (u.pathname !== '/api/items') return Response.json([]);
        requests.push(u.search);
        const limit = Number(u.searchParams.get('limit'));
        const offset = Number(u.searchParams.get('offset'));
        const items = Array.from({ length: Math.max(0, Math.min(limit, TOTAL - offset)) }, (_, k) =>
          item(offset + k),
        );
        return Response.json({ items, total: TOTAL });
      }),
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Catalog filters={{}} onFiltersChange={() => {}} itemLink={(_, card) => card} />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Part 000')).toBeInTheDocument();
    expect(screen.queryByText('Part 050')).toBeNull();

    // Keep "scrolling" until everything is loaded (6 pages: 5 × 50 + 10).
    for (let page = 1; page < 6; page++) {
      scrollToBottom();
      await screen.findByText(`Part ${String(page * 50).padStart(3, '0')}`);
    }
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(TOTAL));
    expect(screen.queryByRole('button', { name: /Show more|Mostra altri/ })).toBeNull();

    // One request per page, always 50 at a time: never above the API limit.
    expect(requests.map((r) => new URLSearchParams(r).get('offset'))).toEqual([
      '0',
      '50',
      '100',
      '150',
      '200',
      '250',
    ]);
    expect(requests.every((r) => new URLSearchParams(r).get('limit') === '50')).toBe(true);
  });
});
