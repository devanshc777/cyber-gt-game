import { describe, expect, it } from 'vitest';
import { website as arena } from './arenas/website';
import { attackerOptions, newGame, resolveRound } from './engine';
import type { GameState } from './types';

const st = arena.settings.attacker.normal;
const at = (s: Partial<GameState>): GameState => ({ ...newGame(st), ...s });
const inside = (s: Partial<GameState> = {}) => at({ phase: 'inside', budget: 4, ...s });
const play = (s: GameState, a: string, d: string) => resolveRound(arena, st, s, a, d);

describe('spec s4: one lock per attack', () => {
  const locks: [string, string][] = [['A6', 'D6'], ['A4', 'D2'], ['A3', 'D3'], ['A1', 'D5'], ['A5', 'D5'], ['A8', 'D4'], ['A2', 'D4']];
  it.each(locks)('%s is stopped by %s and by no other lock', (a, lock) => {
    const from = attackerOptions(arena, 'outside').includes(a) ? at({ budget: 4 }) : inside();
    for (const d of arena.defenders) {
      const hunted = d.id === 'D7' && from.phase === 'inside';
      expect(play(from, a, d.id).result.stopped).toBe(d.id === lock || hunted);
    }
  });
  it('a stopped move does nothing but leave trace', () => {
    const { state, result } = play(at({}), 'A4', 'D2');
    expect([state.phase, state.files, state.intel]).toEqual(['outside', 0, 0]);
    expect(result.traceParts).toEqual([{ why: 'move', n: 2 }, { why: 'stopped', n: 1 }]);
  });
});

describe('spec s4: what each move does', () => {
  it('the three ways in each bring something different', () => {
    expect(play(at({}), 'A6', 'D8').state).toMatchObject({ phase: 'inside', files: 0, intel: 1, trace: 1 });
    expect(play(at({}), 'A4', 'D8').state).toMatchObject({ phase: 'inside', files: 1, intel: 0, trace: 2 });
    expect(play(at({}), 'A3', 'D8').state).toMatchObject({ phase: 'inside', files: 0, intel: 2, trace: 3 });
  });
  it('scan and sniff raise intel up to the cap, and intel adds files to a steal', () => {
    expect(play(at({}), 'A1', 'D8').state.intel).toBe(3);
    expect(play(inside({ intel: 3 }), 'A2', 'D8').state.intel).toBe(3);
    expect(play(inside(), 'A8', 'D8').state.files).toBe(2);
    expect(play(inside({ intel: 3 }), 'A8', 'D8').state.files).toBe(5);
  });
  it('a flood drains what the defender has left after paying', () => {
    expect(play(at({ budget: 4 }), 'A5', 'D1')).toMatchObject({ state: { budget: 2 }, result: { drained: 2, attackSeen: true } });
    expect(play(at({ budget: 1 }), 'A5', 'D8')).toMatchObject({ state: { budget: 1 }, result: { drained: 1 } });
  });
  it('lay low cools three, never below zero', () => {
    expect(play(at({ trace: 5 }), 'A7', 'D1').state.trace).toBe(2);
    expect(play(at({ trace: 1 }), 'A7', 'D8')).toMatchObject({ state: { trace: 0 }, result: { traceDelta: -1, stopped: null } });
  });
});

describe('spec s5: the hunt', () => {
  it('throws out an intruder who moves, and cancels the move', () => {
    const { state, result } = play(inside(), 'A8', 'D7');
    expect(state).toMatchObject({ phase: 'outside', files: 0, trace: 3 });
    expect(result).toMatchObject({ hunt: 'evicted', stopped: true, attackSeen: true });
  });
  it('finds the backdoor instead of you: it burns and the move goes through', () => {
    const { state, result } = play(inside({ backdoor: true }), 'A8', 'D7');
    expect(state).toMatchObject({ phase: 'inside', backdoor: false, files: 2, trace: 2 });
    expect(result).toMatchObject({ hunt: 'backdoor-burned', stopped: false, attackSeen: false });
  });
  it('a backdoor played while an old one burns plants a new one', () => {
    expect(play(inside({ backdoor: true }), 'A9', 'D7')).toMatchObject({ state: { phase: 'inside', backdoor: true }, result: { hunt: 'backdoor-burned' } });
  });
  it('planting during a hunt still gets you thrown out', () => {
    expect(play(inside(), 'A9', 'D7').state).toMatchObject({ phase: 'outside', backdoor: false });
  });
  it('misses a hidden intruder and an empty network the same way', () => {
    expect(play(inside(), 'A7', 'D7').result.hunt).toBe('nothing-found');
    expect(play(at({}), 'A6', 'D7')).toMatchObject({ state: { phase: 'inside' }, result: { hunt: 'nothing-found', attackSeen: false } });
  });
});

describe('spec s5: trace, budget and the end', () => {
  it('monitoring shows the move and adds two', () => {
    const { result } = play(at({}), 'A6', 'D1');
    expect(result).toMatchObject({ attackSeen: true, stopped: false, traceDelta: 3 });
  });
  it('income is paid after costs and capped', () => {
    expect(play(at({ budget: 4 }), 'A7', 'D8').state.budget).toBe(4);
    expect(play(at({ budget: 2 }), 'A7', 'D7').state.budget).toBe(1);
  });
  it('refuses a defence it cannot pay for and an attack from the wrong place', () => {
    expect(() => play(at({ budget: 1 }), 'A6', 'D7')).toThrow();
    expect(() => play(at({}), 'A8', 'D8')).toThrow();
  });
  it('ends on files, trace or dawn, and files beat trace', () => {
    expect(play(inside({ files: 7, trace: 11 }), 'A8', 'D8').state).toMatchObject({ winner: 'attacker', reason: 'stolen' });
    expect(play(at({ trace: 11 }), 'A6', 'D8').state).toMatchObject({ winner: 'defender', reason: 'caught' });
    expect(play(at({ round: 12 }), 'A7', 'D8').state).toMatchObject({ winner: 'defender', reason: 'timeout' });
  });
  it('every change in trace is the sum of its named causes, in every state and pair', () => {
    for (const phase of ['outside', 'inside'] as const) for (const a of attackerOptions(arena, phase)) for (const d of arena.defenders)
      for (const trace of [0, 1, 5]) {
        const s = at({ phase, trace, budget: 4 });
        const { state, result } = play(s, a, d.id);
        expect(result.traceParts.reduce((n, p) => n + p.n, 0)).toBe(state.trace - trace);
        expect(result.traceParts.length).toBeLessThanOrEqual(2);
      }
  });
});
