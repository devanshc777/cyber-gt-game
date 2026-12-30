// Newcomer playtest + rules audit. Run: npx vite-node tools/playtest.ts [games]
// 1. Audit: every round of every match is worked out again from spec s4 and s5 by the independent re-implementation
//    below (its own move tables, no engine helpers) and must match the engine exactly.
// 2. Newcomers: how a player with no strategy (random legal moves) and a simple sensible player do at every level.
import { website as arena } from '../src/engine/arenas/website';
import { newGame, resolveRound } from '../src/engine/engine';
import { attackerView, defenderView, makeAttackerCpu, makeDefenderCpu, type CpuKind } from '../src/engine/cpu';
import { makeRng, type Rng } from '../src/engine/rng';
import type { GameState, Role, RoundResult, Settings } from '../src/engine/types';

const games = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? 2000);

// ---- spec s4, typed out again from the document ----------------------------------------------------------------
interface Attack { where: 'outside' | 'inside' | 'both'; trace: number; lock?: string; enters?: boolean; files?: number; intel?: number; backdoor?: boolean; drain?: number }
const A: Record<string, Attack> = {
  A6: { where: 'outside', trace: 1, lock: 'D6', enters: true, intel: 1 },
  A4: { where: 'outside', trace: 2, lock: 'D2', enters: true, files: 1 },
  A3: { where: 'outside', trace: 3, lock: 'D3', enters: true, intel: 2 },
  A1: { where: 'outside', trace: 1, lock: 'D5', intel: 3 },
  A5: { where: 'outside', trace: 1, lock: 'D5', drain: 2 },
  A8: { where: 'inside', trace: 2, lock: 'D4', files: 2 },
  A2: { where: 'inside', trace: 1, lock: 'D4', intel: 2 },
  A9: { where: 'inside', trace: 1, backdoor: true },
  A7: { where: 'both', trace: -3 },
};
const COST: Record<string, number> = { D6: 1, D2: 1, D3: 1, D5: 1, D4: 2, D1: 1, D7: 2, D8: 0 };

// ---- spec s5, step by step -------------------------------------------------------------------------------------
function expected(st: Settings, s: GameState, a: string, d: string) {
  const m = A[a]!;
  const hiding = a === 'A7';
  const found = d === 'D7' && s.phase === 'inside' && !hiding;
  const evicted = found && !s.backdoor;
  const stopped = !hiding && (m.lock === d || evicted); // 1
  let { phase, files, intel } = s;
  let backdoor = s.backdoor && !found;
  let flooded = 0;
  if (!stopped && !hiding) { // 2
    if (m.enters) phase = 'inside';
    if (m.files) files = Math.min(9, files + m.files + (a === 'A8' ? s.intel : 0));
    intel = Math.min(3, intel + (m.intel ?? 0));
    if (m.backdoor) backdoor = true;
    if (m.drain) flooded = Math.min(m.drain, s.budget - COST[d]!);
  }
  if (evicted) phase = 'outside'; // 3 (a found backdoor burned before the move)
  // 4. The change reported is the sum of the named causes; only the meter itself stops at the limit.
  const change = hiding ? -Math.min(3, s.trace) : m.trace + (stopped ? 1 : 0) + (d === 'D1' ? 2 : 0);
  const trace = Math.min(st.trace, s.trace + change);
  const budget = Math.min(4, s.budget - COST[d]! - flooded + 1); // 5
  const winner: Role | null = files >= 9 ? 'attacker' : trace >= st.trace || s.round >= st.rounds ? 'defender' : null; // 6
  const reason = files >= 9 ? 'stolen' : trace >= st.trace ? 'caught' : s.round >= st.rounds ? 'timeout' : null;
  return {
    state: { round: s.round + 1, phase, files, trace, intel, backdoor, budget, winner, reason },
    result: {
      stopped: hiding ? null : stopped, entered: s.phase === 'outside' && phase === 'inside',
      hunt: d !== 'D7' ? null : evicted ? 'evicted' : found ? 'backdoor-burned' : 'nothing-found',
      filesDelta: files - s.files, traceDelta: change, drained: flooded,
      attackSeen: stopped || d === 'D1' || flooded > 0, // s6
    },
  };
}

/** Field names that differ. Trace parts are checked as a sum: they must add up to the change before any cap. */
function diff(st: Settings, s: GameState, r: RoundResult, n: GameState): string[] {
  const e = expected(st, s, r.attack, r.defense);
  const bad = [
    ...Object.entries(e.state).filter(([k, v]) => n[k as keyof GameState] !== v).map(([k]) => `state.${k}`),
    ...Object.entries(e.result).filter(([k, v]) => r[k as keyof RoundResult] !== v).map(([k]) => `result.${k}`),
  ];
  const sum = r.traceParts.reduce((t, p) => t + p.n, 0);
  if (Math.max(0, Math.min(st.trace, s.trace + sum)) !== n.trace) bad.push('traceParts');
  if (A[r.attack]!.where !== 'both' && A[r.attack]!.where !== s.phase) bad.push('move from the wrong place');
  if (COST[r.defense]! > s.budget) bad.push('unaffordable defence');
  return bad;
}

let rounds = 0;
const errors: string[] = [];
function audit(st: Settings, s: GameState, r: RoundResult, n: GameState) {
  rounds++;
  const bad = diff(st, s, r, n);
  if (bad.length && errors.length < 10) errors.push(`R${r.round} ${r.attack} vs ${r.defense}: ${bad.join(', ')}`);
}

// the audit has to be able to fail: hand it one deliberately wrong round first
{
  const st = arena.settings.attacker.normal, s = newGame(st);
  const out = resolveRound(arena, st, s, 'A4', 'D8');
  if (diff(st, s, out.result, out.state).length || !diff(st, s, out.result, { ...out.state, trace: out.state.trace + 1 }).includes('state.trace')) {
    throw new Error('audit self-test failed');
  }
}

// ---- players ---------------------------------------------------------------------------------------------------
type Player = (s: GameState, h: RoundResult[], rng: Rng) => string;
const pick = <T>(xs: T[], rng: Rng) => xs[Math.floor(rng() * xs.length)]!;
const legal = (s: GameState, role: Role) => role === 'attacker'
  ? Object.keys(A).filter((a) => A[a]!.where === 'both' || A[a]!.where === s.phase)
  : Object.keys(COST).filter((d) => COST[d]! <= s.budget);

const random = (role: Role): Player => (s, _h, rng) => pick(legal(s, role), rng);
/** Gets in by any of the three doors, steals, and lays low when the trace is within 3 of the limit. */
const sensibleAttacker = (st: Settings): Player => (s, _h, rng) =>
  st.trace - s.trace <= 3 ? 'A7' : s.phase === 'inside' ? 'A8' : pick(['A6', 'A4', 'A3'], rng);
/** Locks something at random; hunts when files moved last round. */
const sensibleDefender: Player = (s, h, rng) => {
  if ((h.at(-1)?.filesDelta ?? 0) > 0 && s.budget >= COST.D7!) return 'D7';
  const locks = ['D6', 'D2', 'D3', 'D5', 'D4'].filter((d) => COST[d]! <= s.budget);
  return locks.length ? pick(locks, rng) : 'D8';
};

/** Reads the screen: keeps enough budget to answer a break-in, and answers one with a hunt or encryption. */
const carefulDefender: Player = (s, h, rng) => {
  const last = [...h].reverse().find((r) => r.hunt === 'evicted' || r.filesDelta > 0 || (r.traceDelta === 3 && !r.stopped) || (r.attackSeen && r.defense === 'D1'));
  const inside = !!last && last.hunt !== 'evicted' && (last.filesDelta > 0 || last.entered || last.phaseBefore === 'inside');
  if (inside && s.budget >= 2) return pick(['D7', 'D4'], rng);
  if (s.budget <= 2) return 'D8';
  return pick(['D6', 'D2', 'D3', 'D1'], rng);
};

// The CPU each level puts in front of you.
type Level = 'easy' | 'normal' | 'hard' | 'learned';
const FOE: Record<Role, Record<Level, CpuKind>> = {
  attacker: { easy: 'random', normal: 'half', hard: 'nash', learned: 'trained' },
  defender: { easy: 'random', normal: 'half', hard: 'nash', learned: 'trained' },
};

console.log(`${games} games per row (95% error about ${(98 / Math.sqrt(games)).toFixed(1)} points)\n`);
console.log('side      level    player     win%   stolen/caught/dawn %   avg rounds');
for (const role of ['attacker', 'defender'] as Role[]) {
  for (const level of ['easy', 'normal', 'hard', 'learned'] as Level[]) {
    const st = arena.settings[role][level === 'learned' ? 'normal' : level];
    const cpuA = makeAttackerCpu(FOE[role][level], arena, st), cpuD = makeDefenderCpu(FOE[role][level], arena, st);
    const players: [string, Player][] = [
      ['random', random(role)], ['sensible', role === 'attacker' ? sensibleAttacker(st) : sensibleDefender],
      ...(role === 'defender' ? [['careful', carefulDefender] as [string, Player]] : []),
    ];
    for (const [label, me] of players) {
      let won = 0, total = 0;
      const why = { stolen: 0, caught: 0, timeout: 0 };
      for (let g = 0; g < games; g++) {
        const rng = makeRng(1000 + g);
        let s = newGame(st);
        const h: RoundResult[] = [];
        while (!s.winner) {
          const a = role === 'attacker' ? me(s, h, rng) : cpuA(attackerView(s, h), rng);
          const d = role === 'defender' ? me(s, h, rng) : cpuD(defenderView(s, h), rng);
          const out = resolveRound(arena, st, s, a, d);
          audit(st, s, out.result, out.state);
          h.push(out.result);
          s = out.state;
        }
        won += +(s.winner === role);
        why[s.reason!]++;
        total += h.length;
      }
      const p = (x: number) => `${Math.round((100 * x) / games)}`.padStart(3);
      console.log(`${role.padEnd(9)} ${level.padEnd(8)} ${label.padEnd(9)} ${p(won)}%   ${p(why.stolen)} / ${p(why.caught)} / ${p(why.timeout)}        ${(total / games).toFixed(1)}`);
    }
  }
}
console.log(`\naudit: ${rounds.toLocaleString('en-US')} rounds re-derived from the spec, ${errors.length ? 'MISMATCHES:' : 'all match'}`);
errors.forEach((e) => console.log('  ' + e));
if (errors.length) process.exitCode = 1;
