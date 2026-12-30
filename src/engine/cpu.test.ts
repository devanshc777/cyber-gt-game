import { describe, expect, it } from 'vitest';
import { website as arena } from './arenas/website';
import { newGame, resolveRound } from './engine';
import { attackerView, belief, defenderView, insideBelief, makeAttackerCpu, makeDefenderCpu, type CpuKind } from './cpu';
import { playMatch } from './match';
import { makeRng } from './rng';
import { solved } from './solve';
import type { GameState, RoundResult } from './types';

const st = arena.settings.attacker.normal;
const run = (moves: [string, string][]) => {
  let state: GameState = newGame(st);
  const history: RoundResult[] = [];
  for (const [a, d] of moves) { const o = resolveRound(arena, st, state, a, d); state = o.state; history.push(o.result); }
  return { state, history };
};
const winRate = (a: CpuKind, d: CpuKind, n: number) => {
  const rng = makeRng(3), att = makeAttackerCpu(a, arena, st), def = makeDefenderCpu(d, arena, st);
  let w = 0;
  for (let i = 0; i < n; i++) w += +(playMatch(arena, st, att, def, rng).final.winner === 'attacker');
  return w / n;
};

describe('the exact solution', () => {
  const sol = solved(arena, st);
  it('puts the start near even, and orders obvious states', () => {
    const s = newGame(st);
    expect(sol.value(s)).toBeGreaterThan(0.4);
    expect(sol.value(s)).toBeLessThan(0.55);
    expect(sol.value({ ...s, phase: 'inside', intel: 1 })).toBeGreaterThan(sol.value(s));
    expect(sol.value({ ...s, trace: 9 })).toBeLessThan(sol.value(s));
  });
  it('has no pure answer to the three doors', () => {
    const { M } = sol.stage(newGame(st));
    const maximin = Math.max(...M.map((r) => Math.min(...r)));
    const minimax = Math.min(...M[0]!.map((_, j) => Math.max(...M.map((r) => r[j]!))));
    expect(minimax - maximin).toBeGreaterThan(0.01);
  });
});

describe('the defender only knows what it saw', () => {
  it('its view never carries place, intel or an unseen attack', () => {
    const { state, history } = run([['A6', 'D8']]);
    const v = defenderView(state, history);
    expect(v.history[0]!.seen).toBeNull();
    expect(JSON.stringify(v)).not.toMatch(/inside|intel|A6/);
  });
  it('belief: certain after monitoring, unsure after a quiet +1, low after an eviction', () => {
    const b = (m: [string, string][]) => { const { state, history } = run(m); return insideBelief(arena, st, defenderView(state, history)); };
    expect(b([['A6', 'D1']])).toBe(1);
    const quiet = b([['A6', 'D8']]);
    expect(quiet).toBeGreaterThan(0.05);
    expect(quiet).toBeLessThan(0.95);
    expect(b([['A6', 'D8'], ['A8', 'D7']])).toBe(0);
  });
  it('belief always keeps the true state possible', () => {
    const rng = makeRng(11), att = makeAttackerCpu('random', arena, st), def = makeDefenderCpu('random', arena, st);
    for (let g = 0; g < 25; g++) {
      let state = newGame(st); const history: RoundResult[] = [];
      while (!state.winner) {
        const o = resolveRound(arena, st, state, att(attackerView(state, history), rng), def(defenderView(state, history), rng));
        state = o.state; history.push(o.result);
        const hs = belief(arena, st, defenderView(state, history));
        expect(hs.reduce((s, h) => s + h.p, 0)).toBeCloseTo(1, 9);
        expect(hs.some((h) => h.phase === state.phase && h.backdoor === state.backdoor && h.intel === state.intel)).toBe(true);
      }
    }
  });
});

describe('CPU strength', () => {
  it('Nash punishes random play from both seats', () => {
    expect(winRate('nash', 'random', 60)).toBeGreaterThan(0.8);
    expect(winRate('random', 'nash', 60)).toBeLessThan(0.25);
  });
});
