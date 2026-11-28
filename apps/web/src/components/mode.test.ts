import { describe, expect, it } from 'vitest';
import { modeFromPath } from './mode';

describe('modeFromPath', () => {
  it.each([
    ['/', 'browse'],
    ['/locations', 'browse'],
    ['/manager-like', 'browse'],
    ['/manage', 'manage'],
    ['/manage/categories', 'manage'],
  ])('%s → %s', (path, mode) => {
    expect(modeFromPath(path)).toBe(mode);
  });
});
