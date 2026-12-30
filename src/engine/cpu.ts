// CPU opponents, spec s8. Every CPU sees only its seat's information (s6): the attacker sees everything except the
// defender's next move; the defender sees everything except where the attacker is and what it knows.
import type { Arena, GameState, HuntResult, Phase, RoundResult, Settings } from './types';
import { affordable, attackerOptions, resolveRound } from './engine';
import { solveZeroSum } from './lp';
import { solved, type Solved } from './solve';
import type { Rng } from './rng';
import trainedPolicy from './trained-policy.json';

/** half: random half the time, greedy the other half. */
export type CpuKind = 'random' | 'half' | 'greedy' | 'nash' | 'trained';

/** Learned average strategies per state bucket (written by tools/train.ts). */
export interface Policy {
  games: number;
  attacker: Record<string, Record<string, number>>;
  defender: Record<string, Record<string, number>>;
}

/** The attacker's own state is the full state: the defender's budget and past moves are public. */
export interface AttackerView { state: GameState; history: { phase: Phase; attack: string; defense: string }[] }

export interface DefenderRound {
  defense: string;
  /** The attack and where it came from, only when it was seen. */
  seen: { attack: string; phase: Phase; stopped: boolean | null } | null;
  hunt: HuntResult | null;
  filesDelta: number;
  traceDelta: number;
  drained: number;
}
export interface DefenderView {
  round: number; budget: number; files: number; trace: number;
  history: DefenderRound[];
}

export const defenderRound = (r: RoundResult): DefenderRound => ({
  defense: r.defense,
  seen: r.attackSeen ? { attack: r.attack, phase: r.phaseBefore, stopped: r.stopped } : null,
  hunt: r.hunt, filesDelta: r.filesDelta, traceDelta: r.traceDelta, drained: r.drained,
});

export function attackerView(state: GameState, history: RoundResult[]): AttackerView {
  return { state, history: history.map((r) => ({ phase: r.phaseBefore, attack: r.attack, defense: r.defense })) };
}
export function defenderView(state: GameState, history: RoundResult[]): DefenderView {
  return { round: state.round, budget: state.budget, files: state.files, trace: state.trace, history: history.map(defenderRound) };
}

// ---------------------------------------------------------------------------------------------------------
// The defender's belief: a probability for each thing it cannot see (place, backdoor, intel), updated by Bayes' rule.

export interface Hidden { phase: Phase; backdoor: boolean; intel: number; p: number }

/** How likely the defender thinks each attack is from a given state: mostly equilibrium play, partly anything. */
function attackOdds(sol: Solved, s: GameState): Map<string, number> {
  const { rows, M } = sol.stage(s);
  const x = solveZeroSum(M).row;
  return new Map(rows.map((a, i) => [a, 0.6 * x[i]! + 0.4 / rows.length]));
}

/** Everything the attacker could be right now, given only what the defender saw. */
export function belief(arena: Arena, st: Settings, v: DefenderView): Hidden[] {
  const sol = solved(arena, st);
  let hs: Hidden[] = [{ phase: 'outside', backdoor: false, intel: 0, p: 1 }];
  let pub = { files: 0, trace: 0, budget: st.budget };
  v.history.forEach((h, i) => {
    const next = new Map<string, Hidden>();
    let after = pub;
    for (const x of hs) {
      const s: GameState = { ...pub, round: i + 1, phase: x.phase, backdoor: x.backdoor, intel: x.intel, winner: null, reason: null };
      for (const [a, odds] of attackOdds(sol, s)) {
        const { state: n, result: r } = resolveRound(arena, st, s, a, h.defense);
        const o = defenderRound(r);
        const same = o.filesDelta === h.filesDelta && o.traceDelta === h.traceDelta && o.drained === h.drained && o.hunt === h.hunt
          && o.seen?.attack === h.seen?.attack && o.seen?.phase === h.seen?.phase;
        if (!same) continue;
        const k = `${n.phase}${n.backdoor}${n.intel}`;
        const e = next.get(k) ?? { phase: n.phase, backdoor: n.backdoor, intel: n.intel, p: 0 };
        e.p += x.p * odds;
        next.set(k, e);
        after = { files: n.files, trace: n.trace, budget: n.budget };
      }
    }
    const total = [...next.values()].reduce((s, e) => s + e.p, 0);
    hs = [...next.values()].map((e) => ({ ...e, p: e.p / total }));
    pub = after;
  });
  return hs;
}

/** Chance the attacker is inside, from the defender's evidence alone. */
export const insideBelief = (arena: Arena, st: Settings, v: DefenderView) =>
  belief(arena, st, v).reduce((s, h) => s + (h.phase === 'inside' ? h.p : 0), 0);

// Coarse state buckets for the trained CPU: few enough that regret matching visits each one often.
const band3 = (x: number, a: number, b: number) => (x < a ? 0 : x < b ? 1 : 2);
const stageOf = (round: number, st: Settings) => band3(round, st.rounds / 3 + 1, (2 * st.rounds) / 3 + 1);
export function attackerBucket(v: AttackerView, st: Settings): string {
  const s = v.state;
  return `${s.phase}${s.backdoor ? '+' : ''}|r${band3(st.trace - s.trace, 4, 7)}|f${band3(s.files, 4, 7)}|$${band3(s.budget, 2, 3)}|t${stageOf(s.round, st)}`;
}
export function defenderBucket(v: DefenderView, st: Settings, inside: number): string {
  return `b${band3(inside, 0.3, 0.8)}|$${band3(v.budget, 2, 3)}|r${band3(st.trace - v.trace, 4, 7)}|f${band3(v.files, 4, 7)}|t${stageOf(v.round, st)}`;
}

// ---------------------------------------------------------------------------------------------------------
// Sampling helpers.

function sample(ids: string[], weights: number[], rng: Rng): string {
  const total = weights.reduce((a, b) => a + Math.max(0, b), 0);
  let r = rng() * total;
  for (let i = 0; i < ids.length; i++) if ((r -= Math.max(0, weights[i]!)) < 0) return ids[i]!;
  return ids[ids.length - 1]!;
}

function argmax(ids: string[], score: (i: number) => number, rng: Rng): string {
  let best = -Infinity;
  let top: string[] = [];
  ids.forEach((id, i) => {
    const s = score(i);
    if (s > best + 1e-9) [best, top] = [s, [id]];
    else if (Math.abs(s - best) <= 1e-9) top.push(id);
  });
  return top[Math.floor(rng() * top.length)]!;
}

const any = (ids: string[], rng: Rng) => ids[Math.floor(rng() * ids.length)]!;
/** How often each option has been seen, starting from one round's worth of "could be anything". */
const frequency = (ids: string[], seen: string[]) => {
  const w = ids.map((id) => 1 / ids.length + seen.filter((s) => s === id).length);
  const total = w.reduce((a, b) => a + b, 0);
  return w.map((x) => x / total);
};

export type AttackerCpu = (v: AttackerView, rng: Rng) => string;
export type DefenderCpu = (v: DefenderView, rng: Rng) => string;

export function makeAttackerCpu(kind: CpuKind, arena: Arena, st: Settings, policy: Policy = trainedPolicy as Policy): AttackerCpu {
  const random: AttackerCpu = (v, rng) => any(attackerOptions(arena, v.state.phase), rng);
  if (kind === 'random') return random;
  const sol = solved(arena, st);
  // Fictitious play: best reply to the defences it has seen so far.
  const greedy: AttackerCpu = (v, rng) => {
    const { rows, cols, M } = sol.stage(v.state);
    const mix = frequency(cols, v.history.map((h) => h.defense));
    return argmax(rows, (i) => M[i]!.reduce((s, m, j) => s + mix[j]! * m, 0), rng);
  };
  const nash: AttackerCpu = (v, rng) => {
    const { rows, M } = sol.stage(v.state);
    return sample(rows, solveZeroSum(M).row, rng);
  };
  if (kind === 'greedy') return greedy;
  if (kind === 'nash') return nash;
  if (kind === 'trained') return (v, rng) => {
    const ids = attackerOptions(arena, v.state.phase);
    const p = policy.attacker[attackerBucket(v, st)];
    const w = ids.map((a) => p?.[a] ?? 0);
    return w.some((x) => x > 0) ? sample(ids, w, rng) : nash(v, rng);
  };
  return (v, rng) => (rng() < 0.5 ? random(v, rng) : greedy(v, rng));
}

/** This round for a defender who cannot see the attacker: one matrix per place it could be in, weighted by belief. */
export function hiddenStage(arena: Arena, st: Settings, v: DefenderView, hs = belief(arena, st, v)) {
  const sol = solved(arena, st);
  const cols = affordable(arena, v.budget);
  const types = hs.filter((h) => h.p > 0.01).map((h) => ({
    h,
    ...sol.stage({ round: v.round, files: v.files, trace: v.trace, budget: v.budget, phase: h.phase, backdoor: h.backdoor, intel: h.intel, winner: null, reason: null }),
  }));
  return { cols, types };
}

export function makeDefenderCpu(kind: CpuKind, arena: Arena, st: Settings, policy: Policy = trainedPolicy as Policy): DefenderCpu {
  const random: DefenderCpu = (v, rng) => any(affordable(arena, v.budget), rng);
  if (kind === 'random') return random;
  // Best reply to the attacks it has seen, in each place the attacker might be.
  const greedy: DefenderCpu = (v, rng) => {
    const { cols, types } = hiddenStage(arena, st, v);
    const cost = cols.map((_, j) => types.reduce((s, t) => {
      const mix = frequency(t.rows, v.history.filter((h) => h.seen?.phase === t.h.phase).map((h) => h.seen!.attack));
      return s + t.h.p * t.M.reduce((q, row, i) => q + mix[i]! * row[j]!, 0);
    }, 0));
    return argmax(cols, (j) => -cost[j]!, rng);
  };
  // Equilibrium against every place at once. A row is a plan: "if I am outside do X, if inside do Y". Backdoor and
  // intel are averaged within a place, so the table stays at most 6 x 4 rows.
  const nash: DefenderCpu = (v, rng) => {
    const { cols, types } = hiddenStage(arena, st, v);
    const blend = (phase: Phase) => {
      const ts = types.filter((t) => t.h.phase === phase);
      return ts.length ? ts[0]!.rows.map((_, i) => cols.map((_, j) => ts.reduce((s, t) => s + t.h.p * t.M[i]![j]!, 0))) : [cols.map(() => 0)];
    };
    const M: number[][] = [];
    for (const o of blend('outside')) for (const n of blend('inside')) M.push(cols.map((_, j) => o[j]! + n[j]!));
    return sample(cols, solveZeroSum(M).col, rng);
  };
  if (kind === 'greedy') return greedy;
  if (kind === 'nash') return nash;
  if (kind === 'trained') return (v, rng) => {
    const ids = affordable(arena, v.budget);
    const p = policy.defender[defenderBucket(v, st, insideBelief(arena, st, v))];
    const w = ids.map((d) => p?.[d] ?? 0);
    return w.some((x) => x > 0) ? sample(ids, w, rng) : nash(v, rng);
  };
  return (v, rng) => (rng() < 0.5 ? random(v, rng) : greedy(v, rng));
}
