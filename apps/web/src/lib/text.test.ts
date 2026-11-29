import { describe, expect, it } from 'vitest';
import { fold, matchesAll, parsePath } from './text';

describe('text utils', () => {
  it('fold removes accents and case', () => expect(fold('Più Èlettrico')).toBe('piu elettrico'));
  it('parsePath splits on / and trims', () =>
    expect(parsePath(' Armadio / /Cassetto 3 ')).toEqual(['Armadio', 'Cassetto 3']));
  it('matchesAll requires every word', () => {
    expect(matchesAll('Laboratorio › Armadio › Cassetto 3', 'arm cass')).toBe(true);
    expect(matchesAll('Laboratorio › Armadio', 'arm cass')).toBe(false);
    expect(matchesAll('Laboratorio › Armadio', 'lab/arm')).toBe(true);
  });
});
