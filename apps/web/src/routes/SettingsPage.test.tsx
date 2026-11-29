import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { routeTree } from '../router';
import { setLanguage } from '../i18n';

afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  await setLanguage('en');
  localStorage.clear();
});

describe('Settings', () => {
  it('switches language immediately, updates <html lang> and remembers the choice', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ status: 'ok', version: '0.1.0' })),
    );
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ['/settings'] }),
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(await screen.findByText('0.1.0')).toBeInTheDocument();

    await userEvent.click(await screen.findByRole('radio', { name: /Italiano/ }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Impostazioni' })).toBeInTheDocument(),
    );
    expect(document.documentElement.lang).toBe('it');
    expect(localStorage.getItem('open-inventory.language')).toBe('it');
    expect(screen.getByRole('radio', { name: /Italiano/ })).toHaveAttribute('aria-checked', 'true');
  });
});
