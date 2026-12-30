// Player-facing text. Rules text lives in docs/GAME-SPEC.md; this is the short form.
// Working copy: the game name and wording are Devansh's call.
import { website as arena } from '../engine/arenas/website';

export const TITLE = 'ATTACKER // DEFENDER';
export const SUBTITLE = 'One thief. One guard. One night.';

export const LEVEL_NAME = { easy: 'Easy', normal: 'Normal', hard: 'Hard', learned: 'Self-taught' } as const;

/** What a move does if nothing stops it. A few words: the card has no room for more, and neither has the player. */
export const DOES: Record<string, string> = {
  A6: 'Get inside quietly, +1 intel',
  A4: 'Get inside and grab 1 file',
  A3: 'Get inside with an admin login, +2 intel',
  A1: 'Learn the layout, +3 intel',
  A5: 'Drain 2 of their budget',
  A8: 'Steal files',
  A2: 'Listen in, +2 intel',
  A9: 'From next round, a hunt finds this, not you',
  A7: 'Hunts miss you',
  D6: 'Staff ignore the bait',
  D2: 'The web form is locked down',
  D3: 'Passwords alone are not enough',
  D5: 'Ports closed, floods filtered',
  D4: 'Copied files are useless',
  D1: 'See their move. +2 trace on it',
  D7: 'Throw out anyone moving inside',
  D8: 'Bank this round\'s budget',
};

/** The real-world idea behind each move, for the how-to-play sheet. */
export const REAL: Record<string, string> = {
  A6: 'A fake email gets a member of staff to hand over their login.',
  A4: 'Database commands typed into a web form that does not check its input.',
  A3: 'Trying password after password until one works.',
  A1: 'Checking which doors a network has open before touching any.',
  A5: 'Drowning a service in traffic so the team is busy keeping it up.',
  A8: 'Copying data out of the network.',
  A2: 'Listening to unencrypted traffic inside the network.',
  A9: 'Leaving a second way in, in case the first is found.',
  D6: 'People who know the trick do not click.',
  D2: 'A filter in front of the website that drops malicious input.',
  D3: 'A second check, such as a phone code, on every login.',
  D5: 'Closes unused ports and limits floods of traffic.',
  D4: 'Scrambled data is worth nothing to a thief.',
  D1: 'Watching the logs live: it stops nothing, but it sees everything.',
  D7: 'Searching your own network for someone already in it.',
};

/** What each meter means, shown when the player taps its "?". */
export const HELP: Record<string, string> = {
  CLOCK: 'Twelve half-hour rounds, midnight to 6 AM. If the attacker has not finished by dawn, the defender wins.',
  FILES: 'Files stolen so far. The attacker wins at 9. A clean steal takes 2, plus 1 for each intel.',
  TRACE: 'Evidence against the attacker. Every move adds the number on its card, +1 if it was stopped, +2 if Monitoring was on. When it is full, the attacker is caught. Lay Low takes 3 off.',
  INTEL: 'What the attacker knows about the network, up to 3. Each point adds 1 file to every steal.',
  BUDGET: 'Spent on defences. The defender earns 1 every round and can hold 4.',
  INSIDE: 'How likely it is that the attacker is inside, worked out from what you have seen: how the trace moved, whether files left, what your hunts found.',
};

export interface Slide { kind: 'goal' | 'locks' | 'trace' | 'inside'; title: string; lines: string[] }

export const BRIEFING: Record<'attacker' | 'defender', Slide[]> = {
  attacker: [
    { kind: 'goal', title: 'Steal 9 files before dawn', lines: ['You have twelve rounds, midnight to 6 AM.', 'Get through one of three doors. Then empty the vault.'] },
    { kind: 'locks', title: 'Every attack has one lock', lines: ['You both choose in secret. If they chose your lock, you are stopped. If not, it works.', 'There is no luck. The only unknown is them.'] },
    { kind: 'trace', title: 'Every move leaves a trace', lines: ['The cost is on the card. +1 if you are stopped, +2 if they are monitoring.', 'Trace full: caught. Lay Low takes 3 off.'] },
    { kind: 'inside', title: 'Inside, they can hunt you', lines: ['A Threat Hunt throws you out if you are moving.', 'It misses you if you Lay Low. If you planted a Backdoor in an earlier round, it finds that instead.'] },
  ],
  defender: [
    { kind: 'goal', title: 'Keep the vault until dawn', lines: ['Twelve rounds, midnight to 6 AM. Lose 9 files and it is over.', 'Hold out, or fill the trace meter and catch them.'] },
    { kind: 'locks', title: 'Every attack has one lock', lines: ['You both choose in secret. Choose the right lock and the attack is stopped.', 'There is no luck. The only unknown is them.'] },
    { kind: 'trace', title: 'You only see what you stop', lines: ['A quiet break-in is not announced. Watch the trace: its size is a clue.', 'Monitoring shows their move and adds 2 trace to it.'] },
    { kind: 'inside', title: 'If they are inside, hunt', lines: ['A Threat Hunt throws out anyone moving. It finds nothing if they are hiding, or not there.', 'You earn 1 budget a round. A hunt costs 2, so choose when.'] },
  ],
};

/** Plain-language result: why it ended, and one thing to try next. */
export const END_TEXT = {
  attacker: {
    stolen: { head: 'THE VAULT IS EMPTY', why: 'You got all 9 files out.', next: 'Try a harder level, or sit on the other side of the desk.' },
    caught: { head: 'CAUGHT', why: 'Your trace filled up.', next: 'Lay Low before you are close to the limit, and leave room for +1 if you are stopped.' },
    timeout: { head: 'DAWN', why: 'The sun came up before you had 9 files.', next: 'Get in by 1 AM, and learn before you steal: with 3 intel, two steals are enough.' },
  },
  defender: {
    stolen: { head: 'THE VAULT IS EMPTY', why: 'They got all 9 files out.', next: 'When files leave, they are inside. Encryption stops the next steal; a hunt throws them out.' },
    caught: { head: 'CAUGHT', why: 'The trace filled up and you had them.', next: 'Try a harder level, or see how it feels from the street.' },
    timeout: { head: 'DAWN', why: 'You held the vault until 6 AM.', next: 'Try a harder level: less budget, and a thief with no habits to catch.' },
  },
} as const;

export const nameOf = (id: string) => [...arena.attackers, ...arena.defenders].find((x) => x.id === id)!.name;

/** Round n as a time of night: round 1 is midnight, one round is half an hour. */
export function clock(round: number): string {
  const m = (round - 1) * 30;
  return `${Math.floor(m / 60) || 12}:${m % 60 ? '30' : '00'} AM`;
}
