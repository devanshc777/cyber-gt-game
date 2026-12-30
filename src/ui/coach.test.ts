import { describe, expect, it } from 'vitest';
import { TIPS, costliest, notes, proof, tipFor } from './coach';
import { replayGame, type GameRecord } from './store';

const game = (role: GameRecord['role'], moves: string, level: GameRecord['level'] = 'normal') =>
  replayGame({ at: 0, role, level, moves: moves.split(' ').map((m) => m.split('/') as [string, string]) })!;
const habits = (g: ReturnType<typeof game>, good: boolean) => notes(g).filter((n) => n.good === good).map((n) => n.habit);

describe('saved games', () => {
  it('replays a whole match from its moves, and refuses one that does not fit the rules', () => {
    const g = game('attacker', 'A1/D8 A6/D8 A8/D6 A8/D6');
    expect(g).toMatchObject({ won: true, final: { files: 9, reason: 'stolen' } });
    expect(g.states).toHaveLength(5);
    expect(game('attacker', 'A8/D8')).toBeNull(); // stealing from the street
    expect(game('attacker', 'A6/D8')).toBeNull(); // unfinished
  });
});

describe('coaching', () => {
  it('names the mistake an attacker actually made', () => {
    // two steals into a hunt they could afford, SQL injection every time, never hides, caught on the fifth move
    const g = game('attacker', 'A4/D8 A8/D7 A4/D8 A8/D7 A4/D8');
    expect(g.final.reason).toBe('caught');
    expect(habits(g, false)).toContain('budget');
    expect(habits(g, false)).toContain('sqli');
  });
  it('praises an attacker who only stole when nothing could stop them', () => {
    expect(habits(game('attacker', 'A6/D7 A8/D6 A8/D6 A8/D6'), true)).toContain('budget');
  });
  it('tells a guard who repeats one lock and never looks to stop doing both', () => {
    const g = game('defender', 'A1/D6 A4/D6 A8/D6 A8/D6');
    expect(g.won).toBe(false);
    expect(habits(g, false)).toEqual(expect.arrayContaining(['monitor10', 'sametrain']));
  });
  it('gives no advice at a level where it was measured not to help', () => {
    // a backdoor adds about one point on Hard
    const moves = 'A6/D8 A8/D7 A6/D8 A8/D7 A6/D8 A8/D7';
    expect(habits(game('attacker', moves, 'normal'), false)).toContain('backdoor');
    const hard = replayGame({ at: 0, role: 'attacker', level: 'hard', moves: moves.split(' ').map((m) => m.split('/') as [string, string]) })!;
    expect(habits(hard, false)).not.toContain('backdoor');
  });
  it('finds the costliest attacker move and never grades a defender', () => {
    expect(costliest(game('defender', 'A1/D6 A4/D6 A8/D6 A8/D6'))).toBeNull();
    expect(costliest(game('attacker', 'A6/D8 A8/D7 A6/D8 A8/D7 A6/D8 A8/D7'))).toMatch(/costliest/);
  });
  it('every tip has a measurement, and every level has one to give', () => {
    for (const role of ['attacker', 'defender'] as const) {
      for (const t of TIPS[role]) expect(proof(role, t.habit)).toMatch(/from \d+% wins to \d+%/);
      for (const level of ['easy', 'normal', 'hard', 'learned'] as const) expect(tipFor(role, level, 7).title).toBeTruthy();
    }
  });
});

it('the game never points at the study, by link, by name or by import', () => {
  const files = import.meta.glob(['../main.ts', './*.ts', '../../index.html', '!./*.test.ts', '!./analysis.ts', '!./charts.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  expect(Object.keys(files).length).toBeGreaterThan(8);
  for (const [name, text] of Object.entries(files)) expect(/analysis|equilibrium|game.theory|minimax/i.exec(text)?.[0], name).toBeUndefined();
});
