import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import type { Item, ItemSummary } from '@open-inventory/shared';
import { routeTree } from '../router';
import { ToastProvider } from '../lib/toast';

const CASSETTO = { id: 7, path: ['Lab', 'Cassetto'] };

const summary = (id: number, name: string): ItemSummary => ({
  id,
  name,
  sku: null,
  unit: 'pz',
  parameters: {},
  category: null,
  location: CASSETTO,
  coverUrl: null,
  stock: 10,
  lowStock: false,
  tags: [],
});
const ITEMS = [summary(1, 'LED rosso'), summary(2, 'Resistenza 10k')];
const full = (s: ItemSummary): Item => ({
  ...s,
  images: [],
  stockByLocation: [{ location: CASSETTO, quantity: 10 }],
  suppliers: [],
  documents: [],
  lastPrice: null,
  description: null,
  notes: null,
  minStock: 0,
  createdAt: '',
  updatedAt: '',
});

function fakeServer() {
  const posted: { url: string; body: unknown }[] = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const u = new URL(url, 'http://x');
    if (init?.method === 'POST' && /\/api\/items\/\d+\/movements$/.test(u.pathname)) {
      posted.push({ url: u.pathname, body: JSON.parse(String(init.body)) });
      const movement = {
        id: posted.length,
        type: 'out',
        delta: -1,
        location: CASSETTO,
        note: 'x',
        supplier: null,
        unitPrice: null,
        date: '2026-11-28',
        createdAt: '',
      };
      return Response.json(
        { movement, stock: 9, lowStock: false, stockByLocation: [] },
        { status: 201 },
      );
    }
    if (u.pathname === '/api/items') {
      const q = (u.searchParams.get('q') ?? '').toLowerCase();
      const items = ITEMS.filter((i) => i.name.toLowerCase().includes(q));
      return Response.json({ items, total: items.length });
    }
    const m = u.pathname.match(/^\/api\/items\/(\d+)$/);
    if (m) return Response.json(full(ITEMS.find((i) => i.id === Number(m[1]))!));
    if (u.pathname === '/api/movements') return Response.json({ movements: [], total: 0 });
    if (u.pathname === '/api/config') return Response.json({ currency: 'EUR' });
    return Response.json([]);
  });
  return Object.assign(fetchMock, { posted });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Movements in Manage mode', () => {
  it('records several parts in a series keeping type, date and reason', async () => {
    const server = fakeServer();
    vi.stubGlobal('fetch', server);
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ['/manage/movements'] }),
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </QueryClientProvider>,
    );

    await userEvent.click(
      await screen.findByRole('button', { name: /Nuovo movimento|New movement/ }),
    );
    const dialog = await screen.findByRole('dialog');
    const ui = within(dialog);

    await userEvent.click(ui.getByRole('radio', { name: /Prelievo|Take/ }));
    await userEvent.type(ui.getByRole('textbox', { name: /Motivo|Reason/ }), 'progetto timer');

    for (const [name, qty] of [
      ['LED', '2'],
      ['Resist', '5'],
    ] as const) {
      await userEvent.type(ui.getByRole('combobox', { name: /Componente|Part/ }), name);
      await userEvent.click(await ui.findByRole('option'));
      const quantity = ui.getByRole('textbox', { name: /Quantità|Quantity/ });
      await waitFor(() => expect(quantity).toBeEnabled());
      await userEvent.type(quantity, qty);
      await userEvent.click(ui.getByRole('button', { name: /Registra e continua|Save & next/ }));
      // After saving, it goes back to picking the part, with an empty quantity.
      await ui.findByRole('combobox', { name: /Componente|Part/ });
      expect(ui.getByRole('textbox', { name: /Quantità|Quantity/ })).toHaveValue('');
    }

    expect(
      server.posted.map((p) => [
        p.url,
        (p.body as { type: string; quantity: number; note: string }).quantity,
      ]),
    ).toEqual([
      ['/api/items/1/movements', 2],
      ['/api/items/2/movements', 5],
    ]);
    expect(
      server.posted.every((p) => (p.body as { type: string; note: string }).type === 'out'),
    ).toBe(true);
    expect(server.posted.every((p) => (p.body as { note: string }).note === 'progetto timer')).toBe(
      true,
    );
    expect(ui.getByText(/2 movimenti registrati|2 movements saved/)).toBeInTheDocument();
  });
});
