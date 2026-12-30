// Simulation runner, spec s9. Writes public/data/sim.json, which the analysis page reads.
// Run: npm run sim -- --seed 1 --games 4000
// Every batch has its own seeded stream and they are merged in job order, so the same seed and games give
// byte-identical JSON however many worker processes ran them.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { website as arena } from '../src/engine/arenas/website';
import { newGame, resolveRound } from '../src/engine/engine';
import { solveZeroSum } from '../src/engine/lp';
import { solved } from '../src/engine/solve';
import { makeRng } from '../src/engine/rng';
import { makeAttackerCpu, makeDefenderCpu, type CpuKind } from '../src/engine/cpu';
import { playMatch } from '../src/engine/match';
import { fixedAttackers, fixedDefenders } from './plans';
import type { Difficulty, GameState, Role, Settings } from '../src/engine/types';

const arg = (name: string, dflt: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1]! : dflt;
};
const seed = Number(arg('seed', '1'));
const games = Number(arg('games', '4000'));
const probeGames = Math.max(1, Math.floor(games / 2));
const out = arg('out', 'public/data/sim.json');
const WORKERS = 6;

const round2 = (x: number) => Math.round(x * 100) / 100;
const round4 = (x: number) => Math.round(x * 1e4) / 1e4;
const pct = (x: number, n: number) => round2((100 * x) / n);

const kinds: CpuKind[] = ['random', 'half', 'greedy', 'nash', 'trained'];
const probeCpus: CpuKind[] = ['greedy', 'nash', 'trained'];
const normal = arena.settings.attacker.normal;
const attackerPlans = fixedAttackers(normal);
const defenderPlans = fixedDefenders(arena, normal);

// ---- the jobs ----------------------------------------------------------------------------------------------

type Level = Difficulty | 'learned';
interface Job {
  group: 'grid' | 'ladder' | 'hiding' | 'attackerPlans' | 'defenderPlans';
  label: string; attacker: string; defender: string; st: Settings; games: number; role?: Role; difficulty?: Level;
}

const jobs: Job[] = [];
for (const a of kinds) for (const d of kinds) jobs.push({ group: 'grid', label: `${a} vs ${d}`, attacker: a, defender: d, st: normal, games });
// Difficulty ladder: the Nash CPU stands in for a strong player against the CPU each level gives you.
const foe: Record<Role, Record<Level, CpuKind>> = {
  attacker: { easy: 'random', normal: 'half', hard: 'nash', learned: 'trained' },
  defender: { easy: 'random', normal: 'half', hard: 'nash', learned: 'trained' },
};
for (const difficulty of ['easy', 'normal', 'hard', 'learned'] as Level[]) {
  for (const role of ['attacker', 'defender'] as Role[]) {
    const [a, d] = role === 'attacker' ? ['nash', foe.attacker[difficulty]] : [foe.defender[difficulty], 'nash'];
    const st = arena.settings[role][difficulty === 'learned' ? 'normal' : difficulty];
    jobs.push({ group: 'ladder', label: `player-${role} ${difficulty}`, attacker: a!, defender: d!, st, games, role, difficulty });
  }
}
// Extra Hard vs Hard games: the gap to the visible solution is small, so it needs a tighter error than one cell.
const HIDING_EXTRA = 5;
for (let i = 0; i < HIDING_EXTRA; i++) jobs.push({ group: 'hiding', label: 'nash vs nash extra', attacker: 'nash', defender: 'nash', st: normal, games });
for (const plan of Object.keys(attackerPlans)) for (const d of probeCpus) jobs.push({ group: 'attackerPlans', label: plan, attacker: plan, defender: d, st: normal, games: probeGames });
for (const plan of Object.keys(defenderPlans)) for (const a of probeCpus) jobs.push({ group: 'defenderPlans', label: plan, attacker: a, defender: plan, st: normal, games: probeGames });

function runJob(job: Job, index: number) {
  const { st } = job;
  const rng = makeRng((seed * 7919 + index * 104729) >>> 0);
  const A = attackerPlans[job.attacker] ?? makeAttackerCpu(job.attacker as CpuKind, arena, st);
  const D = defenderPlans[job.defender] ?? makeDefenderCpu(job.defender as CpuKind, arena, st);
  const ended = { stolen: 0, caught: 0, timeout: 0 };
  let rounds = 0, entries = 0, evictions = 0, entered = 0, firstEntry = 0;
  const attackCount: Record<string, number> = {};
  const defenseCount: Record<string, number> = {};
  const lengths = new Array<number>(st.rounds + 1).fill(0);
  for (let g = 0; g < job.games; g++) {
    const { final, history } = playMatch(arena, st, A, D, rng);
    ended[final.reason!]++;
    rounds += history.length;
    lengths[history.length]!++;
    entries += history.filter((r) => r.entered).length;
    evictions += history.filter((r) => r.hunt === 'evicted').length;
    const first = history.find((r) => r.entered);
    if (first) { entered++; firstEntry += first.round; }
    for (const r of history) {
      attackCount[r.attack] = (attackCount[r.attack] ?? 0) + 1;
      defenseCount[r.defense] = (defenseCount[r.defense] ?? 0) + 1;
    }
  }
  const share = (c: Record<string, number>) => Object.fromEntries(Object.entries(c).sort().map(([k, v]) => [k, pct(v, rounds)]));
  return {
    label: job.label, attacker: job.attacker, defender: job.defender, settings: st, games: job.games,
    attackerWin: pct(ended.stolen, job.games), caught: pct(ended.caught, job.games), timeout: pct(ended.timeout, job.games),
    meanRounds: round2(rounds / job.games), lengthHistogram: lengths,
    enteredGames: pct(entered, job.games), meanFirstEntryRound: entered ? round2(firstEntry / entered) : null,
    entriesPerGame: round2(entries / job.games), evictionsPerGame: round2(evictions / job.games),
    attackShare: share(attackCount), defenseShare: share(defenseCount),
  };
}

/** Both sides play the equilibrium with everything visible: followed exactly, state by state, so no sampling. */
function visibleMatch(st: Settings) {
  const sol = solved(arena, st);
  const ended = { stolen: 0, caught: 0, timeout: 0 };
  let meanRounds = 0;
  let live = new Map<string, { s: GameState; p: number }>([['start', { s: newGame(st), p: 1 }]]);
  while (live.size) {
    const next: typeof live = new Map();
    for (const { s, p } of live.values()) {
      const { rows, cols, M } = sol.stage(s);
      const { row, col } = solveZeroSum(M);
      rows.forEach((a, i) => cols.forEach((d, j) => {
        const q = p * row[i]! * col[j]!;
        if (q <= 0) return;
        const n = resolveRound(arena, st, s, a, d).state;
        if (n.reason) {
          ended[n.reason] += q;
          meanRounds += q * s.round;
          return;
        }
        const key = `${n.phase}|${n.backdoor}|${n.files}|${n.trace}|${n.intel}|${n.budget}`;
        const e = next.get(key);
        if (e) e.p += q;
        else next.set(key, { s: n, p: q });
      }));
    }
    live = next;
  }
  return { attackerWin: round2(100 * ended.stolen), caught: round2(100 * ended.caught), timeout: round2(100 * ended.timeout), meanRounds: round2(meanRounds) };
}

// ---- run ---------------------------------------------------------------------------------------------------

type Batch = ReturnType<typeof runJob>;
const worker = arg('worker', '');

if (worker !== '') {
  const mine = jobs.flatMap((j, i) => (i % WORKERS === Number(worker) ? [[i, runJob(j, i)]] : []));
  process.stdout.write(JSON.stringify(mine));
} else {
  const t0 = Date.now();
  const results: Batch[] = new Array(jobs.length);
  await Promise.all(Array.from({ length: WORKERS }, (_, k) => new Promise<void>((done, fail) => {
    const child = spawn(process.execPath, ['node_modules/vite-node/dist/cli.mjs', 'tools/sim.ts', '--', '--seed', `${seed}`, '--games', `${games}`, '--worker', `${k}`],
      { stdio: ['ignore', 'pipe', 'inherit'] });
    let text = '';
    child.stdout.setEncoding('utf8').on('data', (c: string) => (text += c));
    child.on('close', (code) => {
      if (code !== 0) return fail(new Error(`worker ${k} exited ${code}`));
      for (const [i, r] of JSON.parse(text) as [number, Batch][]) results[i] = r;
      done();
    });
  })));

  const of = (group: Job['group']) => jobs.flatMap((j, i) => (j.group === group ? [{ job: j, r: results[i]! }] : []));
  const probes = (group: 'attackerPlans' | 'defenderPlans', plans: string[]) =>
    plans.map((plan) => ({ plan, vs: of(group).filter((x) => x.job.label === plan).map((x) => x.r.attackerWin) }));
  const sol = solved(arena, normal);
  const stage = sol.stage(newGame(normal));
  const mix = solveZeroSum(stage.M);

  const hard = [...of('grid').filter((x) => x.job.label === 'nash vs nash'), ...of('hiding')].map((x) => x.r);
  const hiding = { games: hard.length * games, attackerWin: round2(hard.reduce((s, b) => s + b.attackerWin, 0) / hard.length) };

  const result = {
    seed, games, probeGames, arena: arena.id,
    names: Object.fromEntries([...arena.attackers, ...arena.defenders].map((x) => [x.id, x.name])),
    start: {
      value: round4(mix.value), rows: stage.rows, cols: stage.cols,
      matrix: stage.M.map((r) => r.map(round4)), attackerMix: mix.row.map(round4), defenderMix: mix.col.map(round4),
    },
    visible: visibleMatch(normal),
    hiding,
    grid: of('grid').map((x) => x.r),
    ladder: of('ladder').map((x) => ({ role: x.job.role!, difficulty: x.job.difficulty!, ...x.r })),
    exploit: { cpus: probeCpus, attackerPlans: probes('attackerPlans', Object.keys(attackerPlans)), defenderPlans: probes('defenderPlans', Object.keys(defenderPlans)) },
  };
  mkdirSync(out.replace(/[^/]+$/, '') || '.', { recursive: true });
  writeFileSync(out, JSON.stringify(result, null, 1) + '\n');
  console.error(`wrote ${out}: ${jobs.length} batches in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  const nn = result.grid.find((b) => b.label === 'nash vs nash')!;
  console.error(`start value ${result.start.value}; visible`, result.visible, 'hidden', result.hiding);
  console.error(`nash vs nash: attacker ${nn.attackerWin}% (caught ${nn.caught}%, timeout ${nn.timeout}%), ${nn.meanRounds} rounds, ${nn.entriesPerGame} entries, ${nn.evictionsPerGame} evictions`);
  console.error('nash attack share', nn.attackShare, '\nnash defense share', nn.defenseShare);
  const rr = result.grid.find((b) => b.label === 'random vs random')!;
  console.error('random vs random shares', rr.attackShare, rr.defenseShare);
  for (const l of result.ladder) console.error(`ladder ${l.role} ${l.difficulty}: player-proxy win ${l.role === 'attacker' ? l.attackerWin : round2(100 - l.attackerWin)}%  ${l.meanRounds}r`);
  for (const p of [...result.exploit.attackerPlans, ...result.exploit.defenderPlans]) console.error(p.plan.padEnd(24), p.vs.join('  '));
}
