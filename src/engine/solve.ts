// The whole match solved exactly, as if both sides could see everything: backward induction over every state, with
// a zero-sum LP in each one. value() is the attacker's chance of winning from a state under perfect play; the CPUs
// use it to judge where a round leads, and the balance of the rules is read straight off value(start).
import { attackerOptions, resolveRound } from './engine';
import { solveZeroSum } from './lp';
import type { Arena, GameState, Settings } from './types';

/** A timeout is a loss, but a near miss is worth a sliver more than nothing, so a losing CPU still tries. */
const NEAR_MISS = 0.02;

export interface Stage { rows: string[]; cols: string[]; M: number[][] }
export interface Solved {
  value(s: GameState): number;
  /** This round as a matrix game: attacker's win chance for every pair of moves. */
  stage(s: GameState): Stage;
}

type Spot = Pick<GameState, 'phase' | 'backdoor'>;
const SPOTS: Spot[] = [
  { phase: 'outside', backdoor: false }, { phase: 'inside', backdoor: false }, { phase: 'inside', backdoor: true },
];
const spotOf = (s: Spot) => (s.phase === 'outside' ? 0 : s.backdoor ? 2 : 1);

export function solveArena(arena: Arena, st: Settings): Solved {
  const { files: F, trace: L, rounds: T } = st;
  const K = arena.intelMax + 1, B = arena.budgetMax + 1;
  const idx = (s: GameState) => (((spotOf(s) * F + s.files) * L + s.trace) * K + s.intel) * B + s.budget;
  const V: Float64Array[] = [];
  const value = (s: GameState): number => {
    if (s.reason === 'stolen') return 1;
    if (s.reason === 'caught') return 0;
    if (s.reason === 'timeout') return (NEAR_MISS * s.files) / F;
    return V[s.round]![idx(s)]!;
  };
  const options = { outside: attackerOptions(arena, 'outside'), inside: attackerOptions(arena, 'inside') };
  const stage = (s: GameState): Stage => {
    const rows = options[s.phase];
    const cols = arena.defenders.filter((d) => d.cost <= s.budget).map((d) => d.id);
    return { rows, cols, M: rows.map((a) => cols.map((d) => value(resolveRound(arena, st, s, a, d).state))) };
  };
  for (let round = T; round >= 1; round--) {
    const v = (V[round] = new Float64Array(SPOTS.length * F * L * K * B));
    for (const spot of SPOTS) for (let files = 0; files < F; files++) for (let trace = 0; trace < L; trace++)
      for (let intel = 0; intel < K; intel++) for (let budget = 0; budget < B; budget++) {
        const s: GameState = { ...spot, round, files, trace, intel, budget, winner: null, reason: null };
        const { M } = stage(s);
        // a pure saddle point needs no LP, and most states have one
        let lo = -Infinity, hi = Infinity;
        for (const row of M) lo = Math.max(lo, Math.min(...row));
        for (let c = 0; c < M[0]!.length; c++) hi = Math.min(hi, Math.max(...M.map((r) => r[c]!)));
        v[idx(s)] = hi - lo < 1e-9 ? lo : solveZeroSum(M).value;
      }
  }
  return { value, stage };
}

const cache = new Map<string, Solved>();
/** Solved once per ruleset, then reused. */
export function solved(arena: Arena, st: Settings): Solved {
  const key = JSON.stringify([arena.attackers, arena.defenders, arena.stoppedTrace, arena.watchedTrace, arena.income, arena.budgetMax, arena.intelMax, st]);
  let s = cache.get(key);
  if (!s) cache.set(key, (s = solveArena(arena, st)));
  return s;
}
