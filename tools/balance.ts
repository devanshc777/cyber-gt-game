// Balance check for the current rules: exact value with everything visible, then CPU play with the attacker hidden.
// Run: npx vite-node tools/balance.ts [games] [key=value ...]   e.g. 400 trace=11 hunt=2 encrypt=2
import { website } from '../src/engine/arenas/website';
import { newGame } from '../src/engine/engine';
import { solved } from '../src/engine/solve';
import { makeAttackerCpu, makeDefenderCpu, type CpuKind } from '../src/engine/cpu';
import { playMatch } from '../src/engine/match';
import { makeRng } from '../src/engine/rng';

const args = process.argv.slice(2).filter((a) => a !== '--');
const N = +(args.find((a) => /^\d+$/.test(a)) ?? 300);
const arena = structuredClone(website), st = { ...arena.settings.attacker.normal };
for (const a of args.filter((x) => x.includes('='))) {
  const [k, v] = a.split('=') as [string, string];
  const act = [...arena.attackers, ...arena.defenders].find((x) => k.startsWith(x.id + '.'));
  if (act) (act as unknown as Record<string, unknown>)[k.split('.')[1]!] = +v;
  else if (k in st) (st as unknown as Record<string, number>)[k] = +v;
  else (arena as unknown as Record<string, number>)[k] = +v;
}
const pairs: [CpuKind, CpuKind][] = [['nash', 'nash'], ['greedy', 'greedy'], ['nash', 'greedy'], ['greedy', 'nash'], ['random', 'nash'], ['nash', 'random']];
console.log(args.join(' ') || 'current rules', '| exact value, all visible:', solved(arena, st).value(newGame(st)).toFixed(3));
for (const [a, d] of args.includes('quick') ? pairs.slice(0, 1) : pairs) {
  const rng = makeRng(7), att = makeAttackerCpu(a, arena, st), def = makeDefenderCpu(d, arena, st);
  const n: Record<string, number> = {}, moves: Record<string, number> = {};
  let rounds = 0, entries = 0, evict = 0;
  for (let i = 0; i < N; i++) {
    const g = playMatch(arena, st, att, def, rng);
    n[g.final.reason!] = (n[g.final.reason!] ?? 0) + 1;
    rounds += g.history.length;
    for (const r of g.history) { moves[r.attack] = (moves[r.attack] ?? 0) + 1; moves[r.defense] = (moves[r.defense] ?? 0) + 1; entries += +r.entered; evict += +(r.hunt === 'evicted'); }
  }
  const pc = (x = 0) => `${((100 * x) / N).toFixed(0)}%`;
  console.log(`${a} v ${d}`.padEnd(17), `attacker ${pc(n.stolen)} caught ${pc(n.caught)} timeout ${pc(n.timeout)} | rounds ${(rounds / N).toFixed(1)} in ${(entries / N).toFixed(1)} out ${(evict / N).toFixed(1)}`);
  if (a === 'nash' && d === 'nash') console.log('  ', Object.entries(moves).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${[...arena.attackers, ...arena.defenders].find((x) => x.id === k)!.name} ${((100 * v) / rounds).toFixed(0)}`).join(', '));
}
