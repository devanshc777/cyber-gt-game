import type { Arena, AttackerAction, GameState, HuntResult, Phase, RoundResult, Settings, TracePart } from './types';

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function newGame(settings: Settings): GameState {
  return {
    round: 1, phase: 'outside', files: 0, trace: 0, intel: 0, backdoor: false,
    budget: settings.budget, winner: null, reason: null,
  };
}

export const attackerAction = (arena: Arena, id: string): AttackerAction => {
  const a = arena.attackers.find((x) => x.id === id);
  if (!a) throw new Error(`unknown attack ${id}`);
  return a;
};
export const defenderAction = (arena: Arena, id: string) => {
  const d = arena.defenders.find((x) => x.id === id);
  if (!d) throw new Error(`unknown defence ${id}`);
  return d;
};

/** Attacker actions open in this phase, in arena order. */
export function attackerOptions(arena: Arena, phase: Phase): string[] {
  return arena.attackers.filter((a) => a.phase === phase || a.phase === 'both').map((a) => a.id);
}

/** Defender actions affordable with this budget. */
export function affordable(arena: Arena, budget: number): string[] {
  return arena.defenders.filter((d) => d.cost <= budget).map((d) => d.id);
}

/** Files one successful move takes with this much intel. The move cards print this same number. */
export const filesTaken = (a: AttackerAction, intel: number) => (a.files ?? 0) + (a.intelBonus ? intel : 0);

/**
 * One round, spec s5. There is no dice roll anywhere: both moves decide everything, so every change on screen can
 * be explained by the two cards.
 */
export function resolveRound(
  arena: Arena, settings: Settings, state: GameState, attack: string, defense: string,
): { state: GameState; result: RoundResult } {
  if (state.winner) throw new Error('game is over');
  const a = attackerAction(arena, attack);
  const d = defenderAction(arena, defense);
  if (a.phase !== 'both' && a.phase !== state.phase) throw new Error(`${attack} is not available ${state.phase}`);
  if (d.cost > state.budget) throw new Error(`${defense} costs ${d.cost}, budget is ${state.budget}`);
  const hiding = attack === arena.layLow;
  const inside = state.phase === 'inside';

  // 1. Was it stopped? One lock per attack. A hunt catches anyone moving about inside, unless it finds a backdoor
  //    planted earlier: then the backdoor is burned and the move goes through.
  const found = d.kind === 'hunt' && inside && !hiding;
  const evicted = found && !state.backdoor;
  const stopped = hiding ? null : evicted || a.lock === defense;

  // 2. If not, the move does what its card says.
  let { phase, files, intel, backdoor } = state;
  let drained = 0;
  if (stopped === false) {
    if (a.enter) phase = 'inside';
    files = Math.min(settings.files, files + filesTaken(a, intel));
    intel = Math.min(arena.intelMax, intel + (a.intel ?? 0));
    if (a.backdoor && !found) backdoor = true;
    drained = Math.min(a.drain ?? 0, state.budget - d.cost);
  }

  // 3. What the hunt did.
  let hunt: HuntResult | null = null;
  if (d.kind === 'hunt') {
    hunt = evicted ? 'evicted' : found ? 'backdoor-burned' : 'nothing-found';
    if (evicted) phase = 'outside';
    if (found) backdoor = false;
  }

  // 4. Trace: printed on the card, +1 if stopped, +1 if watched. Hiding cools it.
  const traceParts: TracePart[] = [];
  if (hiding) traceParts.push({ why: 'cooled', n: -Math.min(state.trace, -a.trace) });
  else {
    traceParts.push({ why: 'move', n: a.trace });
    if (stopped) traceParts.push({ why: 'stopped', n: arena.stoppedTrace });
    if (d.kind === 'watch') traceParts.push({ why: 'watched', n: arena.watchedTrace });
  }
  const traceDelta = traceParts.reduce((s, p) => s + p.n, 0);
  const trace = clamp(state.trace + traceDelta, 0, settings.trace);

  // 5. Defender pays, loses what was flooded, then earns the round's income.
  const budget = Math.min(arena.budgetMax, state.budget - d.cost - drained + arena.income);

  // 6. Who won? All the files beats being caught in the same round: the data is already gone.
  let winner: GameState['winner'] = null;
  let reason: GameState['reason'] = null;
  if (files >= settings.files) [winner, reason] = ['attacker', 'stolen'];
  else if (trace >= settings.trace) [winner, reason] = ['defender', 'caught'];
  else if (state.round >= settings.rounds) [winner, reason] = ['defender', 'timeout'];

  return {
    state: { round: state.round + 1, phase, files, trace, intel, backdoor, budget, winner, reason },
    result: {
      round: state.round, phaseBefore: state.phase, attack, defense, stopped,
      entered: !inside && phase === 'inside', hunt,
      filesDelta: files - state.files, traceParts, traceDelta, intelDelta: intel - state.intel, drained,
      // You see an attack when you stop it, when you are watching, or when it floods you.
      attackSeen: stopped === true || d.kind === 'watch' || drained > 0,
    },
  };
}
