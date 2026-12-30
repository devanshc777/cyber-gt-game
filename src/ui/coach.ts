// Tips and coaching. Every piece of advice is tied to a habit measured in simulation (tools/insights.ts), so its order
// and its numbers come from insights.json, and advice that does not help at a level is not given at that level.
import { website as arena } from '../engine/arenas/website';
import { reviewAttack } from '../engine/review';
import type { Role } from '../engine/types';
import { LEVEL_NAME, clock, nameOf } from './copy';
import data from './insights.json';
import { settingsFor, type Level, type Played } from './store';

const wins = data.wins as Record<Role, Record<string, number[]>>;
const at = (role: Role, habit: string, level: Level) => wins[role][habit]![data.levels.indexOf(level)]!;
/** Points a habit adds to (or takes from) a beginner's win rate at this level. */
const effect = (role: Role, habit: string, level: Level) => at(role, habit, level) - at(role, 'base', level);

export interface Tip { habit: string; title: string; text: string }
export const TIPS: Record<Role, Tip[]> = {
  attacker: [
    { habit: 'budget', title: 'Watch their budget', text: 'Encryption and a Threat Hunt both cost 2. When they hold 0 or 1, nothing can stop a steal.' },
    { habit: 'reckless', title: 'Hide before you have to', text: 'Lay Low while you still have 3 trace to spare. One stopped move costs more than its card says.' },
    { habit: 'scan', title: 'Learn, then steal', text: 'A Port Scan before you go in makes every steal bigger, so you need fewer of them.' },
    { habit: 'backdoor', title: 'Plant a way back', text: 'With a Backdoor planted, a hunt finds that instead of you, and your steal still goes through.' },
    { habit: 'sqli', title: 'SQL Injection is the greedy door', text: 'One file now, but no intel for later. Phishing and Brute Force pay off more over a night.' },
  ],
  defender: [
    { habit: 'monitor10', title: 'Not sure? Monitor', text: 'It costs 1, shows you exactly what they did and where they are, and adds 2 trace to it.' },
    { habit: 'read', title: 'Read the trace', text: 'If it jumps by 3 and you saw nothing, only Brute Force does that. They are inside: act now.' },
    { habit: 'sametrain', title: 'Never lean on one lock', text: 'There are three doors. Guard the same one every round and they walk through another.' },
    { habit: 'blind', title: 'Do not hunt on a hunch', text: 'A hunt costs 2 and finds nobody on the street. Wait for a sign: a theft, a +3, or Monitoring.' },
    { habit: 'reserve1', title: 'Keep a coin back', text: 'You earn 1 a round and a hunt costs 2. Spend your last coin on a guess and you cannot answer a break-in.' },
  ],
};

const HABIT: Record<string, string> = {
  budget: 'Waiting for their budget to run low', reckless: 'Never hiding', scan: 'Scanning before going in', backdoor: 'Planting a backdoor before each steal',
  sqli: 'Always using SQL Injection', monitor10: 'Monitoring whenever they were unsure', read: 'Reading a +3 trace as a break-in',
  sametrain: 'Playing the same lock every round', blind: 'Hunting on a hunch', reserve1: 'Keeping one coin back',
};

/** The measurement behind a tip, in words. */
export function proof(role: Role, habit: string, level: Level = 'normal'): string {
  const a = at(role, 'base', level), b = at(role, habit, level);
  return `${HABIT[habit]} took a simulated beginner from ${a}% wins to ${b}% on ${LEVEL_NAME[level]} (${data.games.toLocaleString('en-US')} games).`;
}

/** A tip worth giving at this level, a different one each time. */
export function tipFor(role: Role, level: Level, n: number): Tip {
  const useful = TIPS[role].filter((t) => Math.abs(effect(role, t.habit, level)) >= 4);
  const list = useful.length ? useful : TIPS[role];
  return list[n % list.length]!;
}

export interface Note { good: boolean; habit: string; title: string; text: string }
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const LOCKS = arena.defenders.filter((d) => d.kind === 'lock').map((d) => d.id);

/** Everything worth saying about one match, best advice first. */
export function notes(g: Played): Note[] {
  const { role, level } = g.record;
  const rounds = g.history.map((r, i) => ({ r, before: g.states[i]! }));
  const st = settingsFor(role, level);
  const out: Note[] = [];
  const add = (good: boolean, habit: string, title: string, text: string) => out.push({ good, habit, title, text });

  if (role === 'attacker') {
    const steals = rounds.filter((x) => x.r.attack === 'A8');
    const open = steals.filter((x) => x.before.budget >= 2 && !x.before.backdoor);
    const paid = open.filter((x) => x.r.stopped).length;
    if (open.length) add(false, 'budget', 'Watch their budget', `You went for the vault ${times(open.length)} while they could afford to stop you${paid ? `, and they did ${times(paid)}` : ''}. Encryption and a hunt both cost 2: wait until they hold 0 or 1.`);
    else if (steals.length > 1) add(true, 'budget', 'You picked your moments', `All ${steals.length} steals came when they could not stop you, or with a backdoor behind you.`);
    const near = rounds.filter((x) => x.r.attack !== 'A7' && st.trace - x.before.trace <= 3);
    if (near.length && g.final.reason === 'caught') add(false, 'reckless', 'Hide sooner', `You made ${near.length === 1 ? 'a move' : `${near.length} moves`} with 3 trace or less to spare. Lay Low takes 3 off, and nothing can stop it.`);
    else if (!near.length && rounds.some((x) => x.r.attack === 'A7')) add(true, 'reckless', 'You kept your cool', 'You never made a move with 3 trace or less to spare.');
    const first = steals[0];
    if (first && first.before.intel === 0) add(false, 'scan', 'Learn before you steal', 'Your first steal went in with no intel, so it could only take 2 files. A Port Scan first makes every steal take up to 5.');
    const sql = rounds.filter((x) => x.r.attack === 'A4').length;
    const doors = rounds.filter((x) => ['A6', 'A4', 'A3'].includes(x.r.attack)).length;
    if (sql >= 2 && sql > doors / 2) add(false, 'sqli', 'Try the other doors', `${sql} of your ${doors} tries at a door were SQL Injection. Phishing and Brute Force come with intel, which grows every steal after it.`);
    const thrown = rounds.filter((x) => x.r.hunt === 'evicted').length;
    if (thrown && !rounds.some((x) => x.r.attack === 'A9')) add(false, 'backdoor', 'Plant a way back', `You were thrown out ${times(thrown)} and never planted a Backdoor. With one in place, the hunt finds that instead.`);
  } else {
    const watched = rounds.filter((x) => x.r.defense === 'D1').length;
    const unseen = rounds.filter((x) => !x.r.attackSeen && x.r.attack !== 'A7').length;
    if (watched <= 1 && unseen >= 2) add(false, 'monitor10', 'Turn Monitoring on', `They made ${unseen} moves you never saw, and you ${watched ? 'monitored only once' : 'never monitored'}. It costs 1, shows their move and place, and adds 2 trace.`);
    else if (watched >= 3) add(true, 'monitor10', 'You kept watch', `You monitored ${times(watched)}. That is the strongest habit a guard can have.`);
    const jumps = rounds.slice(0, -1).filter((x, i) => x.r.attack === 'A3' && x.r.entered && !x.r.attackSeen && !['D7', 'D4', 'D1'].includes(rounds[i + 1]!.r.defense));
    if (jumps.length) add(false, 'read', 'Read the trace', `At ${clock(jumps[0]!.r.round)} the trace jumped by 3 and nothing showed. Only Brute Force does that, so they were already inside.`);
    const locks = rounds.filter((x) => LOCKS.includes(x.r.defense));
    const most = LOCKS.map((id) => ({ id, n: locks.filter((x) => x.r.defense === id).length })).sort((a, b) => b.n - a.n)[0]!;
    if (most.n >= 4 && most.n > locks.length * 0.6) add(false, 'sametrain', 'Mix your locks', `${most.n} of your ${locks.length} locks were ${nameOf(most.id)}. Once they notice, they use another way in.`);
    const empty = rounds.filter((x) => x.r.defense === 'D7' && x.before.phase === 'outside').length;
    if (empty) add(false, 'blind', 'Hunt on a sign, not a hunch', `You hunted ${times(empty)} while they were still on the street. Wait for a theft, a +3 jump, or Monitoring to place them.`);
    const hits = rounds.filter((x) => x.r.hunt === 'evicted').length;
    if (hits) add(true, 'base', 'Good hunting', `You threw them out ${times(hits)}.`);
    const broke = rounds.filter((x) => x.r.attack === 'A8' && !x.r.stopped && x.before.budget < 2).length;
    if (broke) add(false, 'reserve1', 'Keep a coin back', `They emptied part of the vault ${times(broke)} while you could not afford Encryption or a hunt.`);
  }
  // most useful first, and nothing that does not help at this level
  return out.filter((n) => n.good || Math.abs(effect(role, n.habit, level)) >= 4)
    .sort((a, b) => Math.abs(effect(role, b.habit, level)) - Math.abs(effect(role, a.habit, level)));
}

/** The attacker's costliest move, or null when nothing stood out. */
export function costliest(g: Played): string | null {
  if (g.record.role !== 'attacker') return null;
  const worst = reviewAttack(arena, settingsFor('attacker', g.record.level), g.states, g.history).reduce((a, b) => (b.lost > a.lost ? b : a));
  if (worst.lost < 5) return null;
  const s = g.states[worst.round - 1]!;
  return `<b>Your costliest choice: ${nameOf(worst.mine)} at ${clock(worst.round)}.</b> You were ${s.phase} with ${s.trace} trace and they held ${s.budget} budget. ${nameOf(worst.best)} was the stronger move, by about ${Math.round(worst.lost)} points of winning chance against a good guard.`;
}
