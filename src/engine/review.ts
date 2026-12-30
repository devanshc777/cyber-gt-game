// Grades an attacker's own moves after a match: how much winning chance each one gave away against a strong defender.
// It judges the choice, not the outcome. Attackers only: they see everything, so the exact solution applies. For a
// defender it would be wrong, because the solver gives no value to finding out where the attacker is: in simulation it
// scored "never defend" above "monitor every round", which wins far more (docs/INSIGHTS.md).
import { solveZeroSum } from './lp';
import { solved } from './solve';
import type { Arena, GameState, RoundResult, Settings } from './types';

export interface MoveReview {
  round: number;
  mine: string;
  /** Winning chance given away, in points out of 100. */
  lost: number;
  /** The strongest move there. Equals `mine` when nothing was clearly better. */
  best: string;
}

/** states[i] is the position before round i + 1. */
export function reviewAttack(arena: Arena, st: Settings, states: GameState[], history: RoundResult[]): MoveReview[] {
  const sol = solved(arena, st);
  return history.map((r, i) => {
    const { rows, M } = sol.stage(states[i]!);
    const { col } = solveZeroSum(M);
    const worth = M.map((row) => row.reduce((sum, m, j) => sum + col[j]! * m, 0));
    const top = Math.max(...worth);
    const lost = Math.max(0, 100 * (top - worth[rows.indexOf(r.attack)]!));
    return { round: r.round, mine: r.attack, lost, best: lost < 1 ? r.attack : rows[worth.indexOf(top)]! };
  });
}
