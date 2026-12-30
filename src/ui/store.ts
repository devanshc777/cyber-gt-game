// The player's own games, kept in this browser only. Rounds have no dice, so the list of moves is the whole match:
// everything else is replayed from it.
import { website as arena } from '../engine/arenas/website';
import { newGame, resolveRound } from '../engine/engine';
import type { Difficulty, GameState, Role, RoundResult } from '../engine/types';

export type Level = Difficulty | 'learned';
export interface GameRecord {
  at: number;
  role: Role;
  level: Level;
  /** One [attack, defence] pair per round. */
  moves: [string, string][];
}
export interface Played { record: GameRecord; states: GameState[]; history: RoundResult[]; final: GameState; won: boolean }

const KEY = 'games-v3', KEEP = 200;
export const settingsFor = (role: Role, level: Level) => arena.settings[role][level === 'learned' ? 'normal' : level];

/** Null when the record does not fit today's rules, for example after a rules change. */
export function replayGame(record: GameRecord): Played | null {
  try {
    const st = settingsFor(record.role, record.level);
    const states = [newGame(st)], history: RoundResult[] = [];
    for (const [a, d] of record.moves) {
      const o = resolveRound(arena, st, states.at(-1)!, a, d);
      states.push(o.state);
      history.push(o.result);
    }
    const final = states.at(-1)!;
    return final.winner ? { record, states, history, final, won: final.winner === record.role } : null;
  } catch {
    return null;
  }
}

function read<T>(key: string, empty: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? 'null') as T | null) ?? empty;
  } catch {
    return empty; // private mode, or something else wrote here
  }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode: the game still works */ }
}

/** Newest first, only games that still replay. */
export function allGames(): Played[] {
  const list = read<GameRecord[]>(KEY, []);
  return (Array.isArray(list) ? list : []).map(replayGame).filter((g) => g !== null).reverse();
}
export const saveGame = (r: GameRecord) => write(KEY, [...read<GameRecord[]>(KEY, []), r].slice(-KEEP));
export const clearGames = () => write(KEY, []);

/** Has this side's briefing been seen? The first match opens with it, later ones start straight away. */
export const briefed = (role: Role) => read<string[]>('briefed', []).includes(role);
export const setBriefed = (role: Role) => write('briefed', [...new Set([...read<string[]>('briefed', []), role])]);
