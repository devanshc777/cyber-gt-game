import { describe, expect, it } from 'vitest';
import { solveZeroSum } from './lp';

describe('solveZeroSum', () => {
  it('solves rock-paper-scissors', () => {
    const s = solveZeroSum([[0, -1, 1], [1, 0, -1], [-1, 1, 0]]);
    expect(s.value).toBeCloseTo(0, 9);
    s.row.forEach((x) => expect(x).toBeCloseTo(1 / 3, 9));
    s.col.forEach((x) => expect(x).toBeCloseTo(1 / 3, 9));
  });

});
