import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { today, type Item, type ItemImage, type StockLine } from '@open-inventory/shared';
import { routeTree } from '../../router';
import { ToastProvider } from '../../lib/toast';

const img = (id: number): ItemImage => ({
  id,
  width: 10,
  height: 10,
  urls: { thumb: `/t${id}.webp`, medium: `/m${id}.webp`, full: `/f${id}.jpg` },
});

const CASSETTO = { id: 7, path: ['Lab', 'Cassetto'] };

/** Fake server with the bare minimum for part pages: part, photos and movements. */
function fakeServer() {
  let stock = 3;
  const posted: unknown[] = [];
  const deleted: string[] = [];
  let history = [
    {
      id: 42,
      type: 'in',
      delta: 2,
      location: CASSETTO,
      note: 'doppio',
      supplier: null,
      unitPrice: null,
      date: '2026-11-28',
      createdAt: '2026-11-28 10:00:00',
    },
  ];
  const lines = (): StockLine[] => [{ location: CASSETTO, quantity: stock }];
  const item = (): Item => ({
    id: 1,
    name: 'Arduino',
    sku: null,
    unit: 'pz',
    parameters: {},
    category: null,
    location: CASSETTO,
    coverUrl: '/t1.webp',
    images: [img(1)],
    stock,
    lowStock: false,
    tags: [],
    stockByLocation: lines(),
    suppliers: [],
    documents: [],
    lastPrice: null,
    description: null,
    notes: null,
    minStock: 0,
    createdAt: '',
    updatedAt: '',
  });

  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    if (url === '/api/items/1/movements' && method === 'POST') {
      const body = JSON.parse(String(init!.body)) as { type: 'in' | 'out'; quantity: number };
      posted.push(body);
      const delta = body.type === 'in' ? body.quantity : -body.quantity;
      stock += delta;
      const movement = {
        id: 99,
        type: body.type,
        delta,
        location: CASSETTO,
        note: 'x',
        date: '2026-11-28',
        createdAt: '2026-11-28 10:00:00',
      };
      return Response.json(
        { movement, stock, lowStock: false, stockByLocation: lines() },
        { status: 201 },
      );
    }
    if (url === '/api/items/1/movements/42' && method === 'DELETE') {
      deleted.push(url);
      stock -= 2;
      history = [];
      return Response.json({ stock, lowStock: false, stockByLocation: lines() });
    }
    if (url.startsWith('/api/items/1/movements'))
      return Response.json({ movements: history, total: history.length });
    if (url === '/api/items/1') return Response.json(item());
    if (url === '/api/config') return Response.json({ currency: 'EUR' });
    if (url.startsWith('/api/items/suggestions'))
      return Response.json({ parameterKeys: [], units: [] });
    return Response.json([]);
  });
  return Object.assign(fetchMock, { posted, deleted, stock: () => stock });
}

function renderAt(path: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('part page in Browse mode', () => {
  it('is read-only: shows stock and photos, no commands that modify', async () => {
    vi.stubGlobal('fetch', fakeServer());
    renderAt('/items/1');
    await screen.findByText('Arduino');

    expect(document.querySelector('img[src="/m1.webp"]')).not.toBeNull();
    expect(screen.getByText(/^(Giacenza|Stock)$/).parentElement).toHaveTextContent('3 pz');
    // No file input, no movements: the only action is the explicit switch to Manage mode.
    expect(document.querySelector('input[type="file"]')).toBeNull();
    expect(screen.queryByRole('button', { name: /movimento|movement/i })).toBeNull();
    expect(screen.getByRole('link', { name: /Modifica|Edit/ })).toHaveAttribute(
      'href',
      '/manage/items/1',
    );
    // The history is visible but doesn't open.
    expect(await screen.findByText('doppio')).toBeInTheDocument();
    expect(screen.getByText('doppio').closest('[role="button"]')).toBeNull();
  });
});

describe('stock in Manage mode', () => {
  it('a movement requires a reason and sends it to the server', async () => {
    const server = fakeServer();
    vi.stubGlobal('fetch', server);
    renderAt('/manage/items/1');

    await userEvent.click(
      await screen.findByRole('button', { name: /Nuovo movimento|New movement/ }),
    );
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByRole('textbox', { name: /Quantità|Quantity/ }), '5');

    const confirm = within(dialog).getByRole('button', { name: /^(Carica|Add stock)$/ });
    expect(confirm).toBeDisabled(); // the reason is missing

    await userEvent.type(
      within(dialog).getByRole('textbox', { name: /Motivo|Reason/ }),
      'ordine LCSC',
    );
    await userEvent.click(confirm);

    await waitFor(() => expect(server.stock()).toBe(8));
    expect(server.posted).toEqual([
      {
        type: 'in',
        quantity: 5,
        locationId: CASSETTO.id,
        note: 'ordine LCSC',
        date: today(),
        supplierId: null,
        unitPrice: null,
      },
    ]);
  });

  it('a movement in the history opens and can be deleted', async () => {
    const server = fakeServer();
    vi.stubGlobal('fetch', server);
    vi.stubGlobal('confirm', () => true);
    renderAt('/manage/items/1');

    await userEvent.click((await screen.findByText('doppio')).closest('[role="button"]')!);
    const dialog = await screen.findByRole('dialog', { name: /Modifica movimento|Edit movement/ });
    await userEvent.click(
      within(dialog).getByRole('button', { name: /Elimina movimento|Delete movement/ }),
    );

    await waitFor(() => expect(server.deleted).toEqual(['/api/items/1/movements/42']));
    expect(server.stock()).toBe(1);
  });

  it('computes the unit price from the purchase total', async () => {
    const server = fakeServer();
    vi.stubGlobal('fetch', server);
    renderAt('/manage/items/1');

    await userEvent.click(
      await screen.findByRole('button', { name: /Nuovo movimento|New movement/ }),
    );
    const dialog = await screen.findByRole('dialog');
    const ui = within(dialog);
    await userEvent.type(ui.getByRole('textbox', { name: /Quantità|Quantity/ }), '5');
    await userEvent.type(ui.getByRole('textbox', { name: /Totale|Total/ }), '12,99');
    // Shown with the locale decimal separator; English in jsdom.
    expect(ui.getByRole('textbox', { name: /Prezzo unitario|Unit price/ })).toHaveValue('2.598');

    await userEvent.type(ui.getByRole('textbox', { name: /Motivo|Reason/ }), 'Amazon order');
    await userEvent.click(ui.getByRole('button', { name: /^(Carica|Add stock)$/ }));
    await waitFor(() => expect(server.posted).toHaveLength(1));
    expect(server.posted[0]).toMatchObject({ type: 'in', quantity: 5, unitPrice: 2.598 });
  });
});
