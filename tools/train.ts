// Trains the "learned" CPU tier by regret matching in self-play (Hart & Mas-Colell 2000).
// Both sides learn at once, one regret table per coarse state bucket. After each round every move the side
// could have played is scored against what the opponent actually did (the attacker's win chance from the state
// that pair leads to), and regret accumulates for the ones that would have done better. The average strategy ships.
// Run: npx vite-node tools/train.ts [games] [seed]   -> src/engine/trained-policy.json
import { writeFileSync } from 'node:fs';
import { website as arena } from '../src/engine/arenas/website';
import { newGame, resolveRound } from '../src/engine/engine';
import { attackerBucket, attackerView, defenderBucket, defenderView, insideBelief, type Policy } from '../src/engine/cpu';
import { solved } from '../src/engine/solve';
import { makeRng, type Rng } from '../src/engine/rng';
import type { RoundResult } from '../src/engine/types';

const nums = process.argv.slice(2).filter((a) => /^\d+$/.test(a));
const games = Number(nums[0] ?? 60000);
const seed = Number(nums[1] ?? 1);
const st = arena.settings.attacker.normal;
const sol = solved(arena, st);
const rng = makeRng(seed);

type Table = Record<string, Record<string, number>>;
const regret = { attacker: {} as Table, defender: {} as Table };
const sum = { attacker: {} as Table, defender: {} as Table };

function strategy(t: Table, bucket: string, legal: string[]): number[] {
  const r = (t[bucket] ??= {});
  const pos = legal.map((a) => Math.max(0, r[a] ?? 0));
  const total = pos.reduce((x, y) => x + y, 0);
  return total > 0 ? pos.map((x) => x / total) : legal.map(() => 1 / legal.length);
}

function draw(w: number[], r: Rng): number {
  let x = r();
  for (let i = 0; i < w.length; i++) if ((x -= w[i]!) < 0) return i;
  return w.length - 1;
}

const t0 = Date.now();
for (let g = 0; g < games; g++) {
  let s = newGame(st);
  const hist: RoundResult[] = [];
  while (!s.winner) {
    const dv = defenderView(s, hist);
    const ab = attackerBucket(attackerView(s, hist), st);
    const db = defenderBucket(dv, st, insideBelief(arena, st, dv));
    const { rows, cols, M } = sol.stage(s);
    const aMix = strategy(regret.attacker, ab, rows), dMix = strategy(regret.defender, db, cols);
    const i = draw(aMix, rng), j = draw(dMix, rng);

    // Accumulate the average strategy, then the regrets against the realised opponent move.
    const sa = (sum.attacker[ab] ??= {}), sd = (sum.defender[db] ??= {});
    const ra = regret.attacker[ab]!, rd = regret.defender[db]!;
    rows.forEach((x, k) => {
      sa[x] = (sa[x] ?? 0) + aMix[k]!;
      ra[x] = (ra[x] ?? 0) + M[k]![j]! - M[i]![j]!;
    });
    cols.forEach((y, k) => {
      sd[y] = (sd[y] ?? 0) + dMix[k]!;
      rd[y] = (rd[y] ?? 0) + M[i]![j]! - M[i]![k]!;
    });

    const out = resolveRound(arena, st, s, rows[i]!, cols[j]!);
    hist.push(out.result);
    s = out.state;
  }
}

const normalise = (t: Table): Table => Object.fromEntries(Object.entries(t).sort().map(([b, row]) => {
  const total = Object.values(row).reduce((x, y) => x + y, 0);
  return [b, Object.fromEntries(Object.entries(row).sort().map(([k, v]) => [k, Math.round((v / total) * 1e4) / 1e4]))];
}));
const policy: Policy = { games, attacker: normalise(sum.attacker), defender: normalise(sum.defender) };
writeFileSync('src/engine/trained-policy.json', JSON.stringify(policy, null, 1) + '\n');
console.error(`trained on ${games} self-play games in ${((Date.now() - t0) / 1000).toFixed(0)}s: ${Object.keys(policy.attacker).length} attacker buckets, ${Object.keys(policy.defender).length} defender buckets`);
