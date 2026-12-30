// Writes report/NUMBERS.md from public/data/sim.json: every number the report quotes, in one place, never typed by hand.
// Run: npx vite-node tools/report-numbers.ts  (after any npm run sim)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const sim = JSON.parse(readFileSync('public/data/sim.json', 'utf8'));
const name = (id: string) => sim.names[id] ?? id;
const row = (cells: (string | number)[]) => `| ${cells.join(' | ')} |`;
const table = (head: string[], rows: (string | number)[][]) => [row(head), row(head.map(() => '---')), ...rows.map(row)].join('\n');
const cell = (a: string, d: string) => sim.grid.find((b: any) => b.attacker === a && b.defender === d);
const kinds: string[] = [...new Set<string>(sim.grid.map((b: any) => b.attacker))];
const nn = cell('nash', 'nash');
const round2 = (x: number) => Math.round(x * 100) / 100;
const error = (games: number) => (98 / Math.sqrt(games)).toFixed(1);
const mixLine = (ids: string[], mix: number[]) => ids.map((id, i) => [id, mix[i]!] as const).filter(([, p]) => p > 0)
  .sort((a, b) => b[1] - a[1]).map(([id, p]) => `${name(id)} ${round2(p * 100)}%`).join(', ');
const shares = (m: Record<string, number>) => Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k, v]) => [name(k), `${v}%`]);
const s = sim.start;

const md = [
  '# Report numbers',
  '',
  `Generated from \`public/data/sim.json\` (seed ${sim.seed}) by \`tools/report-numbers.ts\`. Do not edit by hand: rerun the sim, then this script.`,
  `${sim.games.toLocaleString('en-US')} games per CPU batch (95% error about ${error(sim.games)} points), ${sim.probeGames.toLocaleString('en-US')} per fixed-plan cell (about ${error(sim.probeGames)} points).`,
  '',
  '## Start of the match, solved exactly (Normal rules)',
  '',
  `Value to the attacker ${s.value} (win chance with everything visible, a timeout counting 0.02 x share of files stolen).`,
  '',
  table(['', 'equilibrium mix'], [['attacker', mixLine(s.rows, s.attackerMix)], ['defender', mixLine(s.cols, s.defenderMix)]]),
  '',
  table(['attack (row) / defence (col)', ...s.cols.map(name)], s.rows.map((a: string, i: number) => [name(a), ...s.matrix[i].map((v: number) => `${round2(v * 100)}`)])),
  '',
  '## What hiding is worth',
  '',
  table(['Hard vs Hard', 'attacker win', 'caught', 'held to 6 AM', 'mean rounds'], [
    ['everything visible (exact)', `${sim.visible.attackerWin}%`, `${sim.visible.caught}%`, `${sim.visible.timeout}%`, sim.visible.meanRounds],
    [`attacker hidden (${sim.hiding.games.toLocaleString('en-US')} games, about ${error(sim.hiding.games)} points)`, `${sim.hiding.attackerWin}%`, '', '', ''],
  ]),
  '',
  '## CPU vs CPU, attacker win % at Normal',
  '',
  table(['attacker (row) / defender (col)', ...kinds], kinds.map((a) => [a, ...kinds.map((d) => cell(a, d).attackerWin)])),
  '',
  '## Hard vs Hard (Nash vs Nash)',
  '',
  table(['measure', 'value'], [
    ['files stolen (attacker wins)', `${nn.attackerWin}%`], ['caught', `${nn.caught}%`], ['held until 6 AM', `${nn.timeout}%`],
    ['mean rounds', nn.meanRounds], ['games with a break-in', `${nn.enteredGames}%`], ['mean first break-in round', nn.meanFirstEntryRound],
    ['break-ins per game', nn.entriesPerGame], ['evictions per game', nn.evictionsPerGame],
  ]),
  '',
  table(['attacker move', 'share of rounds'], shares(nn.attackShare)),
  '',
  table(['defender move', 'share of rounds'], shares(nn.defenseShare)),
  '',
  '## Difficulty ladder (Nash CPU as the player)',
  '',
  table(['player side', 'level', 'player win %', 'mean rounds', 'settings'], sim.ladder.map((b: any) => [
    b.role, b.difficulty, b.role === 'attacker' ? b.attackerWin : round2(100 - b.attackerWin), b.meanRounds,
    Object.entries(b.settings).map(([k, v]) => `${k} ${v}`).join(', '),
  ])),
  '',
  '## Exploitability: fixed plans vs adaptive CPUs (attacker win %)',
  '',
  table(['fixed attacker plan', ...sim.exploit.cpus], sim.exploit.attackerPlans.map((p: any) => [p.plan, ...p.vs])),
  '',
  table(['fixed defender plan', ...sim.exploit.cpus], sim.exploit.defenderPlans.map((p: any) => [p.plan, ...p.vs])),
  '',
].join('\n');

mkdirSync('report', { recursive: true });
writeFileSync('report/NUMBERS.md', md);
console.log('report/NUMBERS.md', md.length, 'chars');
