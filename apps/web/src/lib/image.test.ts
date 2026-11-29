import { describe, expect, it } from 'vitest';
import { fitInside } from './image';

describe('fitInside', () => {
  it('shrinks the long side', () =>
    expect(fitInside(4000, 3000, 2560)).toEqual({ width: 2560, height: 1920 }));
  it('portrait', () => expect(fitInside(3000, 4000, 2560)).toEqual({ width: 1920, height: 2560 }));
  it('does not enlarge', () =>
    expect(fitInside(800, 600, 2560)).toEqual({ width: 800, height: 600 }));
});
