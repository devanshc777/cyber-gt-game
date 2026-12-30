// Fixed (non-adaptive) plans used to probe CPUs for exploitability. Shared by eval-cpus.ts and sim.ts.
import { insideBelief, type AttackerCpu, type AttackerView, type DefenderCpu, type DefenderView } from '../src/engine/cpu';
import type { Arena, Settings } from '../src/engine/types';

type State = AttackerView['state'];

export function fixedAttackers(st: Settings): Record<string, AttackerCpu> {
  /** Enter by one door, then steal. */
  const rush = (door: (s: State) => string): AttackerCpu => (v) => (v.state.phase === 'inside' ? 'A8' : door(v.state));
  /** The same, but lay low whenever the trace is within 3 of the limit. */
  const careful = (play: AttackerCpu): AttackerCpu => (v, rng) => (st.trace - v.state.trace <= 3 ? 'A7' : play(v, rng));
  const phish = rush(() => 'A6');
  return {
    'phish, steal': phish,
    'SQLi, steal': rush(() => 'A4'),
    'brute, steal': rush(() => 'A3'),
    'careful phish': careful(phish),
    'careful SQLi': careful(rush(() => 'A4')),
    'careful brute': careful(rush(() => 'A3')),
    'careful, turn doors': careful(rush((s) => ['A6', 'A4', 'A3'][s.round % 3]!)),
    'backdoor first': careful((v) => (v.state.phase === 'outside' ? 'A6' : v.state.backdoor ? 'A8' : 'A9')),
    'scan first': careful(rush((s) => (s.intel < 2 ? 'A1' : 'A4'))),
    // Hide on the first round inside and right after any hunt; steal once the hunts stop.
    'hide from hunts': careful((v) => {
      const last = v.history.at(-1);
      if (v.state.phase === 'outside') return 'A6';
      return !last || last.phase === 'outside' || last.defense === 'D7' ? 'A7' : 'A8';
    }),
    'flood only': () => 'A5',
  };
}

export function fixedDefenders(arena: Arena, st: Settings): Record<string, DefenderCpu> {
  /** The wanted move if the budget covers it, else Save Up. */
  const want = (pick: (v: DefenderView) => string): DefenderCpu => (v) => {
    const id = pick(v);
    return arena.defenders.find((d) => d.id === id)!.cost <= v.budget ? id : arena.save;
  };
  return {
    'always Training': want(() => 'D6'),
    'always Web Firewall': want(() => 'D2'),
    'always MFA': want(() => 'D3'),
    'always Net Firewall': want(() => 'D5'),
    'always Monitoring': want(() => 'D1'),
    'encrypt when you can': want(() => 'D4'),
    'hunt when you can': want(() => 'D7'),
    'always Save Up': want(() => 'D8'),
    'lock rotation': want((v) => ['D6', 'D2', 'D3', 'D5', 'D4'][(v.round - 1) % 5]!),
    'train, hunt if inside': want((v) => (insideBelief(arena, st, v) > 0.5 ? 'D7' : 'D6')),
  };
}
