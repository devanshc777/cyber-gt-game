// What actually helps a player? Take one plausible player, change ONE habit, and replay the same seeds at every level.
// The difference is caused by the habit, not by who tends to have it. Writes the tables in docs/INSIGHTS.md and
// src/ui/insights.json, which the in-game tips and coaching read.
// Run: npx vite-node tools/insights.ts [games per cell]   (splits itself over child processes)
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { website as arena } from '../src/engine/arenas/website';
import { affordable, attackerOptions, newGame, resolveRound } from '../src/engine/engine';
import { attackerView, defenderView, makeAttackerCpu, makeDefenderCpu, type CpuKind } from '../src/engine/cpu';
import { reviewAttack } from '../src/engine/review';
import { makeRng, type Rng } from '../src/engine/rng';
import type { GameState, Role, RoundResult, Settings } from '../src/engine/types';

const LEVELS = ['easy', 'normal', 'hard', 'learned'] as const;
type Level = (typeof LEVELS)[number];
const FOE: Record<Level, CpuKind> = { easy: 'random', normal: 'half', hard: 'nash', learned: 'trained' };
type Player = (s: GameState, h: RoundResult[], rng: Rng, st: Settings) => string;
const pick = (xs: string[], rng: Rng) => xs[Math.floor(rng() * xs.length)]!;
const DOORS = ['A6', 'A4', 'A3'];

// ---- attackers: the base player walks in by a random door, steals whenever inside, hides near the limit ----------
interface AttackHabits {
  door?: string[]; margin?: number; scanFirst?: boolean; learn?: number; backdoor?: boolean; hideFirst?: boolean;
  watchBudget?: boolean; flood?: boolean; switchDoor?: boolean;
}
const attacker = (o: AttackHabits): Player => (s, h, rng, st) => {
  const last = h.at(-1);
  if (st.trace - s.trace <= (o.margin ?? 3)) return 'A7';
  if (s.phase === 'outside') {
    if (o.scanFirst && s.intel < 3 && !h.some((r) => r.attack === 'A1')) return 'A1';
    if (o.flood && s.budget >= 2 && last?.attack !== 'A5') return 'A5';
    let doors = o.door ?? DOORS;
    if (o.switchDoor && last?.stopped && doors.length > 1) doors = doors.filter((d) => d !== last.attack);
    return pick(doors, rng);
  }
  if (o.hideFirst && last?.entered) return 'A7';
  if (o.backdoor && !s.backdoor) return 'A9';
  if (s.intel < (o.learn ?? 0)) return 'A2';
  // Encryption and a hunt both cost 2: below that nothing can stop a steal.
  if (o.watchBudget && s.budget >= 2) return s.backdoor ? 'A8' : s.trace > 0 ? 'A7' : 'A9';
  return 'A8';
};
const ATTACK: [string, string, AttackHabits][] = [
  ['base', 'Random door, steal whenever inside, hide with 3 trace left', {}],
  ['phish', 'Always phishing', { door: ['A6'] }], ['sqli', 'Always SQL injection', { door: ['A4'] }], ['brute', 'Always brute force', { door: ['A3'] }],
  ['switch', 'Never try the same door twice in a row after being stopped', { switchDoor: true }],
  ['scan', 'Port Scan before going in', { scanFirst: true }],
  ['learn2', 'Sniff until 2 intel before stealing', { learn: 2 }], ['learn3', 'Sniff until 3 intel before stealing', { learn: 3 }],
  ['backdoor', 'Keep a backdoor planted before every steal', { backdoor: true }],
  ['hide', 'Lie low for one round right after getting in', { hideFirst: true }],
  ['budget', 'Steal only when they have under 2 budget, or behind a backdoor', { watchBudget: true }],
  ['flood', 'Flood first when they have 2 or more budget', { flood: true }],
  ['reckless', 'Never hide', { margin: 0 }], ['late', 'Hide with 1 trace left', { margin: 1 }], ['early', 'Hide with 5 trace left', { margin: 5 }],
  ['noSql', 'Phishing or brute force, never SQL injection', { door: ['A6', 'A3'] }],
  ['all', 'Watch the budget, and only phish or brute force', { watchBudget: true, door: ['A6', 'A3'] }],
  ['allscan', 'Port Scan first, then watch the budget', { watchBudget: true, door: ['A6', 'A3'], scanFirst: true }],
];

// ---- defenders: the base player plays a random affordable lock and hunts after files go missing ------------------
interface DefendHabits { reserve?: number; answer?: string[]; quiet?: string[]; monitor?: number; readTrace?: boolean; blindHunt?: number; same?: string }
const defender = (o: DefendHabits): Player => (s, h, rng) => {
  const can = (id: string) => affordable(arena, s.budget).includes(id);
  if (o.same) return can(o.same) ? o.same : 'D8';
  // what a player reading the screen knows: the last sure sign of where they are
  const sign = [...h].reverse().find((r) => r.hunt === 'evicted' || r.filesDelta > 0 || (r.attackSeen && !r.stopped) || (o.readTrace && r.traceDelta === 3 && !r.attackSeen));
  const inside = !!sign && sign.hunt !== 'evicted' && (sign.filesDelta > 0 || sign.entered || (sign.attackSeen && sign.phaseBefore === 'inside'));
  const answers = (o.answer ?? ['D7']).filter(can);
  if (inside && answers.length) return pick(answers, rng);
  if (inside && o.reserve !== undefined) return 'D8';
  if (o.blindHunt && can('D7') && rng() < o.blindHunt) return 'D7';
  if (s.budget <= (o.reserve ?? 0)) return 'D8';
  if (o.monitor && can('D1') && rng() < o.monitor) return 'D1';
  const locks = (o.quiet ?? ['D6', 'D2', 'D3', 'D5']).filter(can);
  return locks.length ? pick(locks, rng) : 'D8';
};
const DEFEND: [string, string, DefendHabits][] = [
  ['base', 'A random lock every round, hunt after a sure sign they are inside', {}],
  ['reserve1', 'Never drop below 1 budget on a guess', { reserve: 1 }], ['reserve2', 'Never drop below 2 budget on a guess', { reserve: 2 }],
  ['read', 'Also treat a +3 trace as a break-in', { readTrace: true }],
  ['encrypt', 'Answer a break-in with Encryption instead', { answer: ['D4'] }], ['mixanswer', 'Answer with a hunt or Encryption at random', { answer: ['D7', 'D4'] }],
  ['monitor3', 'Monitor a third of the quiet rounds', { monitor: 1 / 3 }], ['monitor10', 'Monitor every quiet round', { monitor: 1 }],
  ['blind', 'Hunt on a hunch a third of the time', { blindHunt: 1 / 3 }],
  ['phishmfa', 'Guard only Phishing and Brute Force', { quiet: ['D6', 'D3'] }],
  ['sametrain', 'Staff Training every round', { same: 'D6' }], ['samehunt', 'Threat Hunt whenever affordable', { same: 'D7' }], ['samesave', 'Only save', { same: 'D8' }],
  ['good', 'Keep 2 in reserve, read the trace, answer with a hunt or Encryption', { reserve: 2, readTrace: true, answer: ['D7', 'D4'] }],
  ['goodwatch', 'The same, and monitor half the quiet rounds', { reserve: 1, readTrace: true, answer: ['D7', 'D4'], monitor: 0.5 }],
  ['watchread', 'Monitor every quiet round, and read a +3 trace', { monitor: 1, readTrace: true }],
  ['watchmix', 'Monitor every quiet round, answer with a hunt or Encryption', { monitor: 1, answer: ['D7', 'D4'] }],
];

interface Cell { role: Role; id: string; level: Level; win: number; stolen: number; caught: number; dawn: number; lost: number | null }

function cell(role: Role, id: string, me: Player, level: Level, games: number): Cell {
  const st = arena.settings[role][level === 'learned' ? 'normal' : level];
  const a = makeAttackerCpu(FOE[level], arena, st), d = makeDefenderCpu(FOE[level], arena, st);
  const n = { stolen: 0, caught: 0, timeout: 0 };
  let win = 0, rated = 0, score = 0;
  for (let g = 0; g < games; g++) {
    const rng = makeRng(5000 + g);
    let s = newGame(st);
    const h: RoundResult[] = [], states = [s];
    while (!s.winner) {
      const att = role === 'attacker' ? me(s, h, rng, st) : a(attackerView(s, h), rng);
      const def = role === 'defender' ? me(s, h, rng, st) : d(defenderView(s, h), rng);
      const o = resolveRound(arena, st, s, att, def);
      h.push(o.result); s = o.state; states.push(s);
    }
    n[s.reason!]++;
    win += +(s.winner === role);
    if (role === 'attacker' && g < 200) { const m = reviewAttack(arena, st, states, h); score += m.reduce((t, x) => t + x.lost, 0) / m.length; rated++; }
  }
  const pc = (x: number) => Math.round((1000 * x) / games) / 10;
  return { role, id, level, win: pc(win), stolen: pc(n.stolen), caught: pc(n.caught), dawn: pc(n.timeout), lost: rated ? Math.round((10 * score) / rated) / 10 : null };
}

const extra: [Role, string, string, Player][] = [
  ['attacker', 'random', 'Any legal move at random', (s, _h, rng) => pick(attackerOptions(arena, s.phase), rng)],
  ['defender', 'random', 'Any affordable move at random', (s, _h, rng) => pick(affordable(arena, s.budget), rng)],
];
const players: [Role, string, string, Player][] = [
  ...ATTACK.map(([id, t, o]) => ['attacker', id, t, attacker(o)] as [Role, string, string, Player]),
  ...DEFEND.map(([id, t, o]) => ['defender', id, t, defender(o)] as [Role, string, string, Player]),
  ...extra,
];
const args = process.argv.slice(2).filter((x) => x !== '--');
const games = +(args[0] ?? 2000);
const jobs = players.flatMap((p) => LEVELS.map((l) => [p, l] as const));

if (args[1]) { // child: every k-th job, result to a file
  const [k, n] = args[1].split('/').map(Number) as [number, number];
  writeFileSync(args[2]!, JSON.stringify(jobs.filter((_, i) => i % n === k).map(([[role, id, , me], l]) => cell(role, id, me, l, games))));
} else {
  const n = 6, dir = mkdtempSync(join(tmpdir(), 'insights-'));
  const files = Array.from({ length: n }, (_, k) => join(dir, `${k}.json`));
  await Promise.all(files.map((f, k) => new Promise<void>((ok, no) => {
    const c = spawn(process.execPath, ['node_modules/vite-node/dist/cli.mjs', 'tools/insights.ts', '--', String(games), `${k}/${n}`, f], { stdio: 'inherit' });
    c.on('exit', (code) => (code ? no(new Error(`shard ${k} exit ${code}`)) : ok()));
  })));
  const cells = files.flatMap((f) => JSON.parse(readFileSync(f, 'utf8')) as Cell[]);
  const at = (role: Role, id: string, l: Level) => cells.find((c) => c.role === role && c.id === id && c.level === l)!;
  const table = (role: Role) => {
    const list = players.filter((p) => p[0] === role);
    const signed = (x: number) => (x > 0 ? `+${x.toFixed(0)}` : x.toFixed(0));
    return [`| Habit | Easy | Normal | Hard | Learned |${role === 'attacker' ? ' Chance given away per move, Normal |' : ''}`, `| --- | --- | --- | --- | --- |${role === 'attacker' ? ' --- |' : ''}`,
      ...list.map(([, id, text]) => `| ${text} | ${LEVELS.map((l) => {
        const c = at(role, id, l), b = at(role, 'base', l);
        return id === 'base' ? `**${c.win.toFixed(0)}%**` : `${c.win.toFixed(0)}% (${signed(c.win - b.win)})`;
      }).join(' | ')} |${role === 'attacker' ? ` ${at(role, id, 'normal').lost!.toFixed(1)} |` : ''}`)].join('\n');
  };
  // The game reads its tips and coaching from the same numbers.
  const wins: Record<string, Record<string, number[]>> = { attacker: {}, defender: {} };
  for (const [role, id] of players) wins[role]![id] = LEVELS.map((l) => Math.round(at(role, id, l).win));
  writeFileSync('src/ui/insights.json', `${JSON.stringify({ games, levels: LEVELS, wins }, null, 1)}\n`);
  const error = (98 / Math.sqrt(games)).toFixed(1);
  const doc = readFileSync('docs/INSIGHTS.md', 'utf8').split('<!-- tables -->')[0]!;
  writeFileSync('docs/INSIGHTS.md', `${doc}<!-- tables -->
Generated by \`tools/insights.ts\`: ${(games * jobs.length).toLocaleString('en-US')} games, ${games.toLocaleString('en-US')} per cell (95% error about ${error} points). Brackets: change from the base player.

### Attacking: win %
${table('attacker')}

### Defending: win %
${table('defender')}
`);
  console.log(readFileSync('docs/INSIGHTS.md', 'utf8').split('<!-- tables -->')[1]);
}
