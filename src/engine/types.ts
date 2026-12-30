// An arena is pure data: everything the spec says about one battleground.
// A new arena is a new file shaped like this, never new engine code.

export type Role = 'attacker' | 'defender';
export type Difficulty = 'easy' | 'normal' | 'hard';
export type Phase = 'outside' | 'inside';

export interface AttackerAction {
  id: string;
  name: string;
  phase: Phase | 'both';
  /** Trace this move always leaves. Negative cools the trail (Lay Low). */
  trace: number;
  /** The one defence that stops it (spec s4). Null: nothing but a hunt can. */
  lock: string | null;
  /** What it does when it is not stopped. */
  enter?: boolean;
  files?: number;
  /** Adds the attacker's intel to the files taken. */
  intelBonus?: boolean;
  intel?: number;
  backdoor?: boolean;
  /** Budget the defender loses. */
  drain?: number;
}

export interface DefenderAction {
  id: string;
  name: string;
  cost: number;
  kind: 'lock' | 'watch' | 'hunt' | 'save';
}

export interface Settings {
  rounds: number;
  /** Files the attacker needs. */
  files: number;
  /** Trace at which the attacker is caught. */
  trace: number;
  /** Defender's starting budget. */
  budget: number;
}

export interface Arena {
  id: string;
  name: string;
  attackers: AttackerAction[];
  defenders: DefenderAction[];
  layLow: string;
  save: string;
  hunt: string;
  /** Extra trace when a move is stopped, by a lock or a hunt. */
  stoppedTrace: number;
  /** Extra trace on any move made while the watch defence is on. */
  watchedTrace: number;
  income: number;
  budgetMax: number;
  intelMax: number;
  settings: Record<Role, Record<Difficulty, Settings>>;
}

export interface GameState {
  round: number;
  phase: Phase;
  files: number;
  trace: number;
  intel: number;
  backdoor: boolean;
  budget: number;
  winner: Role | null;
  reason: 'stolen' | 'caught' | 'timeout' | null;
}

export type HuntResult = 'evicted' | 'backdoor-burned' | 'nothing-found';

export interface TracePart { why: 'move' | 'stopped' | 'watched' | 'cooled'; n: number }

export interface RoundResult {
  round: number;
  phaseBefore: Phase;
  attack: string;
  defense: string;
  /** Null on Lay Low: there was nothing to stop. */
  stopped: boolean | null;
  entered: boolean;
  /** Set whenever the defender hunted. */
  hunt: HuntResult | null;
  filesDelta: number;
  /** Every point of trace has a named cause; they sum to traceDelta. */
  traceParts: TracePart[];
  traceDelta: number;
  intelDelta: number;
  /** Budget lost to a flood this round. */
  drained: number;
  /** The defender saw the attacker's move and place this round. */
  attackSeen: boolean;
}
