import { describe, expect, it } from 'vitest';
import { fitInside } from './image';

describe('fitInside', () => {
  it('riduce il lato lungo', () =>
    expect(fitInside(4000, 3000, 2560)).toEqual({ width: 2560, height: 1920 }));
  it('verticale', () => expect(fitInside(3000, 4000, 2560)).toEqual({ width: 1920, height: 2560 }));
  it('non ingrandisce', () =>
    expect(fitInside(800, 600, 2560)).toEqual({ width: 800, height: 600 }));
});
