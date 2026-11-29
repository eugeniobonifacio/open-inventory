import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { TreeNode } from '@open-inventory/shared';
import { TreeSelect } from './TreeSelect';

const node = (id: number, path: string[], parentId: number | null = null): TreeNode => ({
  id,
  name: path.at(-1)!,
  parentId,
  description: null,
  path,
  itemCount: 0,
});

function setup(allowCreate: boolean) {
  const nodes = [node(1, ['Laboratorio']), node(2, ['Laboratorio', 'Armadio'], 1)];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/ensure-path')) {
      const { path } = JSON.parse(String(init!.body)) as { path: string[] };
      return Response.json(node(9, path, 2));
    }
    return Response.json(nodes);
  });
  vi.stubGlobal('fetch', fetchMock);
  const onChange = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TreeSelect
        kind="locations"
        value={null}
        onChange={onChange}
        allowCreate={allowCreate}
        placeholder="Scegli"
      />
    </QueryClientProvider>,
  );
  return { onChange, fetchMock };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('TreeSelect', () => {
  it('filters by parts of the path and selects', async () => {
    const { onChange } = setup(false);
    await userEvent.click(screen.getByRole('button', { name: 'Scegli' }));
    await userEvent.type(screen.getByRole('combobox'), 'lab arm');
    const options = await screen.findAllByRole('option');
    expect(options).toHaveLength(1);
    await userEvent.click(options[0]!);
    expect(onChange).toHaveBeenCalledWith(2);
  });

  it('creates the typed path with /', async () => {
    const { onChange, fetchMock } = setup(true);
    await userEvent.click(screen.getByRole('button', { name: 'Scegli' }));
    await screen.findAllByRole('option');
    await userEvent.type(screen.getByRole('combobox'), 'Laboratorio / Armadio / Cassetto 3{Enter}');
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(9));
    const call = fetchMock.mock.calls.find(([u]) => String(u).endsWith('/ensure-path'))!;
    expect(JSON.parse(String(call[1]!.body))).toEqual({
      path: ['Laboratorio', 'Armadio', 'Cassetto 3'],
    });
  });

  it('without allowCreate it does not offer creation', async () => {
    setup(false);
    await userEvent.click(screen.getByRole('button', { name: 'Scegli' }));
    await userEvent.type(screen.getByRole('combobox'), 'Nuovo');
    expect(screen.queryByText(/Crea/)).toBeNull();
  });
});
