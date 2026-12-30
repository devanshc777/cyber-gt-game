// Prints a few exactly-solved rounds as JSON for tools/stage_check.py to re-solve independently.
import { website as arena } from '../src/engine/arenas/website';
import { newGame } from '../src/engine/engine';
import { solveZeroSum } from '../src/engine/lp';
import { solved } from '../src/engine/solve';
import type { GameState } from '../src/engine/types';

const st = arena.settings.attacker.normal;
const sol = solved(arena, st);
const start = newGame(st);
const spots: [string, Partial<GameState>][] = [
  ['start of the match', {}],
  ['inside, round 4', { phase: 'inside', round: 4, trace: 3, files: 1 }],
  ['inside with backdoor, round 9', { phase: 'inside', backdoor: true, round: 9, trace: 6, files: 3, budget: 3 }],
  ['outside, near the limit, round 11', { round: 11, trace: 10, files: 6, intel: 1, budget: 4 }],
];
console.log(JSON.stringify(spots.map(([name, patch]) => {
  const stage = sol.stage({ ...start, ...patch });
  return { name, ...stage, ...solveZeroSum(stage.M) };
})));
