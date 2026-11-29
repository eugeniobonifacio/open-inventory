import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TagInput } from './Tags';

function Harness({ onChange }: { onChange: (v: string[]) => void }) {
  const [tags, setTags] = useState<string[]>([]);
  return (
    <TagInput
      value={tags}
      onChange={(v) => {
        setTags(v);
        onChange(v);
      }}
    />
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('TagInput', () => {
  it('adds with Enter and comma, reuses existing spelling, ignores duplicates, Backspace removes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json([{ id: 1, name: 'SMD', itemCount: 3 }])),
    );
    const changes = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Harness onChange={changes} />
      </QueryClientProvider>,
    );
    const input = screen.getByRole('textbox', { name: 'Tags' });
    await userEvent.click(input);
    await screen.findByRole('option', { name: /SMD/ }); // suggestions loaded

    await userEvent.type(input, 'smd{Enter}');
    await userEvent.type(input, '5V,audio,');
    await userEvent.type(input, 'SMD{Enter}'); // duplicate (case-insensitive)
    expect(changes).toHaveBeenLastCalledWith(['SMD', '5V', 'audio']);

    await userEvent.type(input, '{Backspace}');
    expect(changes).toHaveBeenLastCalledWith(['SMD', '5V']);
    expect(screen.getByRole('button', { name: 'Remove tag 5V' })).toBeInTheDocument();
  });
});
