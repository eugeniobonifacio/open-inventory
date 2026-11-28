import { describe, expect, it } from 'vitest';
import { isNavActive, NAV } from './nav';

const activeIn = (mode: 'browse' | 'manage', path: string) =>
  NAV[mode].filter((i) => !i.switchesMode && isNavActive(i, path)).map((i) => i.labelKey);

describe('voce attiva della navigazione', () => {
  it.each([
    ['manage', '/manage', ['nav.items']],
    ['manage', '/manage/items/3', ['nav.items']],
    ['manage', '/manage/movements', ['nav.movements']],
    ['manage', '/manage/registry', ['nav.registry']],
    ['manage', '/manage/suppliers', ['nav.registry']],
    ['manage', '/manage/categories', ['nav.registry']],
    ['browse', '/', ['nav.items']],
    ['browse', '/items/3', ['nav.items']],
    ['browse', '/movements', ['nav.movements']],
  ] as const)('%s %s → %j', (mode, path, expected) => {
    expect(activeIn(mode, path)).toEqual(expected);
  });

  it('Movimenti è raggiungibile in entrambe le modalità', () => {
    expect(NAV.browse.some((i) => i.to === '/movements')).toBe(true);
    expect(NAV.manage.some((i) => i.to === '/manage/movements')).toBe(true);
  });
});
