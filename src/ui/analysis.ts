// The game theory under the game. Single rounds and win chances are solved live in the browser with the same
// exact solver the CPUs use; match statistics read public/data/sim.json, written by `npm run sim`.
import './analysis.css';
import { website as arena } from '../engine/arenas/website';
import { newGame } from '../engine/engine';
import { solveZeroSum } from '../engine/lp';
import { solved, type Solved, type Stage } from '../engine/solve';
import type { GameState, Settings } from '../engine/types';
import policy from '../engine/trained-policy.json';
import { ATTACKER, DEFENDER, attachTooltips, chartPng, diverging, groupedBars, heatmap, hbars, histogram, legend, stack } from './charts';

interface Batch {
  label: string; attacker: string; defender: string; games: number; attackerWin: number; caught: number; timeout: number;
  meanRounds: number; lengthHistogram: number[]; attackShare: Record<string, number>; defenseShare: Record<string, number>;
  entriesPerGame: number; evictionsPerGame: number;
}
interface Sim {
  seed: number; games: number; probeGames: number;
  visible: { attackerWin: number; caught: number; timeout: number; meanRounds: number };
  hiding: { games: number; attackerWin: number };
  grid: Batch[]; ladder: (Batch & { role: string; difficulty: string })[];
  exploit: { cpus: string[]; attackerPlans: { plan: string; vs: number[] }[]; defenderPlans: { plan: string; vs: number[] }[] };
}

const NAME = Object.fromEntries([...arena.attackers, ...arena.defenders].map((x) => [x.id, x.name]));
const SHORT: Record<string, string> = { D6: 'TRAIN', D2: 'WEB FW', D3: 'MFA', D5: 'NET FW', D4: 'ENCRYPT', D1: 'MONITOR', D7: 'HUNT', D8: 'SAVE' };
const CPU: Record<string, string> = { random: 'Easy', half: 'Normal', greedy: 'Greedy', nash: 'Hard', trained: 'Learned' };
const DOORS = ['A6', 'A4', 'A3'];
const GREY = 'rgb(207,206,199)';
const DARK = 'rgb(74,77,75)';

const one = (x: number) => Math.round(x * 10) / 10;
const pc = (p: number) => `${Math.round(p * 100)}%`;
/** 95% error, in points, of a simulated win rate near one half. */
const error = (games: number) => one(98 / Math.sqrt(games));
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const clock = (round: number) => {
  const m = (round - 1) * 30;
  return `${Math.floor(m / 60) || 12}:${m % 60 ? '30' : '00'} AM`;
};

// ---- small building blocks ----------------------------------------------------------------------------------

const win = (file: string, body: string) => `<div class="win"><div class="bar"><span>${file}</span></div><div class="body">${body}</div></div>`;
const wide = (svg: string) => `<p class="note an-swipe">Swipe sideways to see the whole table.</p><div class="an-scroll">${svg}</div>`;

type Option = [value: string | number, label: string];
const select = (name: string, label: string, options: Option[], value: string | number) =>
  `<label>${label}<select name="${name}">${options.map(([v, l]) => `<option value="${v}"${v === value ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
const numbers = (a: number, b: number): Option[] => range(a, b).map((n) => [n, `${n}`]);

/** A row of pickers that redraws `target` whenever one changes. */
function picker(root: HTMLElement, id: string, draw: (v: Record<string, string>) => string) {
  const form = root.querySelector<HTMLFormElement>(`#${id}-pick`)!;
  const out = root.querySelector<HTMLElement>(`#${id}`)!;
  const run = () => (out.innerHTML = draw(Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v)]))));
  form.addEventListener('change', run);
  run();
}

// ---- one solved round ---------------------------------------------------------------------------------------

interface Round extends Stage { value: number; row: number[]; col: number[] }
const solveRound = (sol: Solved, s: GameState): Round => {
  const g = sol.stage(s);
  return { ...g, ...solveZeroSum(g.M) };
};
/** Moves played at least half a percent of the time. */
const used = (ids: string[], mix: number[]) => ids.filter((_, i) => mix[i]! >= 0.005);
const hasSaddle = (M: number[][]) =>
  M.some((row) => row.some((v, j) => v >= Math.max(...M.map((r) => r[j]!)) - 1e-9 && v <= Math.min(...row) + 1e-9));

const matrix = (g: Round) => wide(heatmap({
  rows: g.rows.map((a) => NAME[a]!), cols: g.cols.map((d) => SHORT[d]!), values: g.M, cell: 58, rowW: 132,
  color: (v) => diverging(v * 2 - 1), fmt: (v) => `${Math.round(v * 100)}`,
  tip: (i, j) => `${NAME[g.rows[i]!]} against ${NAME[g.cols[j]!]}: the attacker goes on to win ${pc(g.M[i]![j]!)} of the time`,
}));

const mixes = (g: Round) => `<div class="grid2">
  <div><p class="step-label">ATTACKER PLAYS</p>${hbars(g.rows.map((a, i) => ({ label: NAME[a]!, value: Math.round(g.row[i]! * 100) })), { max: 100, color: ATTACKER, unit: '%' })}</div>
  <div><p class="step-label">DEFENDER PLAYS</p>${hbars(g.cols.map((d, j) => ({ label: NAME[d]!, value: Math.round(g.col[j]! * 100) })), { max: 100, color: DEFENDER, unit: '%' })}</div>
</div>`;

const budgetNote = (budget: number) => (budget >= 2 ? '' : ' Defences the budget cannot pay for are left out.');

/** The entry round: the matrix, both mixes, and what happens to a defender who settles on one lock. */
function doors(sol: Solved, st: Settings, v: Record<string, string>): string {
  const g = solveRound(sol, { ...newGame(st), round: +v.round!, trace: +v.trace!, budget: +v.budget! });
  const locks = g.cols.map((d, j) => {
    const best = g.M.reduce((b, row, i) => (row[j]! > g.M[b]![j]! ? i : b), 0);
    return { d, attack: g.rows[best]!, win: g.M[best]![j]! };
  }).filter((x) => DOORS.some((id) => arena.attackers.find((a) => a.id === id)!.lock === x.d));
  const unused = DOORS.filter((id) => !used(g.rows, g.row).includes(id)).map((id) => NAME[id]!);
  const verdict = hasSaddle(g.M)
    ? 'In this position one pair of moves is stable: neither side gains by switching, so there is nothing to guess.'
    : 'In this position no pair of moves is stable. Whatever one side settles on, the other has a better answer, so both have to mix.';
  return `${matrix(g)}
    <p class="note">Each cell: the attacker's chance of winning the whole night, in %, if this round goes that way and both play perfectly afterwards.${budgetNote(+v.budget!)}</p>
    <p><b>${verdict}</b> With perfect play from here the attacker wins <b>${pc(g.value)}</b> of the time.${unused.length ? ` Not used in this position: ${unused.join(', ')}. A door can be open and still not be worth its trace.` : ''}</p>
    ${mixes(g)}
    ${locks.length ? `<p class="step-label" style="margin-top:14px">IF THE DEFENDER ALWAYS PICKED ONE DOOR LOCK</p>
    <table><thead><tr><th>ALWAYS</th><th>ATTACKER ANSWERS</th><th>AND WINS</th></tr></thead><tbody>
    ${locks.map((x) => `<tr><td>${NAME[x.d]}</td><td>${NAME[x.attack]}</td><td>${pc(x.win)}</td></tr>`).join('')}
    </tbody></table>` : ''}`;
}

/** The inside round, with each side's "nothing to choose between" check written out. */
function inside(sol: Solved, st: Settings, v: Record<string, string>): string {
  const g = solveRound(sol, {
    ...newGame(st), phase: 'inside', round: +v.round!, trace: +v.trace!, budget: +v.budget!, files: +v.files!, backdoor: v.backdoor === '1',
  });
  const againstMix = g.cols.map((_, j) => g.rows.reduce((s, _a, i) => s + g.row[i]! * g.M[i]![j]!, 0));
  const mixAgainst = g.rows.map((_, i) => g.cols.reduce((s, _d, j) => s + g.col[j]! * g.M[i]![j]!, 0));
  const check = (title: string, ids: string[], mix: number[], values: number[]) => `<div><p class="step-label">${title}</p>
    <table><thead><tr><th>MOVE</th><th>ATTACKER WINS</th><th>PLAYED</th></tr></thead><tbody>
    ${ids.map((id, i) => `<tr><td>${NAME[id]}</td><td>${(values[i]! * 100).toFixed(1)}%</td><td>${mix[i]! >= 0.005 ? pc(mix[i]!) : 'never'}</td></tr>`).join('')}
    </tbody></table></div>`;
  return `${matrix(g)}
    <p class="note">Attacker's chance of winning, in %. Time now: ${clock(+v.round!)}.${budgetNote(+v.budget!)}</p>
    ${mixes(g)}
    <div class="grid2" style="margin-top:14px">
      ${check("AGAINST THE ATTACKER'S MIX, EACH DEFENCE GIVES", g.cols, g.col, againstMix)}
      ${check("AGAINST THE DEFENDER'S MIX, EACH ATTACK GIVES", g.rows, g.row, mixAgainst)}
    </div>
    <p class="note">Read the middle column: every move that is actually played gives the same number. Moves never played are worse for the side that would play them.</p>`;
}

/** Exact win chance for every round and trace level. */
function clockMap(sol: Solved, st: Settings, v: Record<string, string>): string {
  const rounds = range(1, st.rounds);
  const traces = range(0, st.trace - 1);
  const values = traces.map((trace) => rounds.map((round) =>
    sol.value({ ...newGame(st), round, trace, phase: v.phase as GameState['phase'], files: +v.files!, budget: +v.budget! })));
  return wide(heatmap({
    rows: traces.map((t) => `trace ${t}`), cols: rounds.map((r) => `${r}`), values, cell: 40, rowW: 74,
    color: (x) => diverging(x * 2 - 1), fmt: (x) => (x < 0.02 ? '<2' : `${Math.round(x * 100)}`),
    tip: (i, j) => `Round ${rounds[j]} (${clock(rounds[j]!)}), trace ${traces[i]}: ${values[i]![j]! < 0.02 ? 'next to no chance for the attacker' : `attacker wins ${pc(values[i]![j]!)}`}`,
  }));
}

type Table = Record<string, Record<string, number>>;
const learned = policy as { games: number; attacker: Table; defender: Table };
const BANDS: Record<string, string[]> = {
  room: ['3 or less', '4 to 6', '7 or more'], files: ['0 to 3', '4 to 6', '7 or 8'], budget: ['0 or 1', '2', '3 or 4'],
  time: ['early (1 to 4)', 'middle (5 to 8)', 'late (9 to 12)'], belief: ['probably outside', 'unsure', 'probably inside'],
};
const bands = (name: string): Option[] => BANDS[name]!.map((l, i) => [i, l]);

function learnedMix(v: Record<string, string>, side: 'attacker' | 'defender'): string {
  const key = side === 'attacker'
    ? `${v.place}|r${v.room}|f${v.files}|$${v.budget}|t${v.time}`
    : `b${v.belief}|$${v.budget}|r${v.room}|f${v.files}|t${v.time}`;
  const row = learned[side][key];
  if (!row) return '<p class="note">This situation never came up in training. There the Learned CPU falls back to the Hard one.</p>';
  const items = Object.entries(row).filter(([, p]) => p >= 0.005).sort((a, b) => b[1] - a[1]).map(([k, p]) => ({ label: NAME[k]!, value: Math.round(p * 100) }));
  return hbars(items, { max: 100, color: side === 'attacker' ? ATTACKER : DEFENDER, unit: '%' });
}

// ---- the page -----------------------------------------------------------------------------------------------

export async function analysis(root: HTMLElement, back: () => void) {
  root.innerHTML = `<div class="top-row"><h2>GAME THEORY ANALYSIS</h2><button class="btn" id="back">MENU</button></div><p id="loading">Solving every position and loading the simulations…</p>`;
  root.querySelector('#back')!.addEventListener('click', back);
  const loading = root.querySelector<HTMLElement>('#loading')!;
  let sim: Sim;
  try {
    sim = await (await fetch(`${import.meta.env.BASE_URL}data/sim.json`)).json();
  } catch {
    loading.textContent = 'No simulation data. Run `npm run sim` to create public/data/sim.json.';
    return;
  }
  // let the loading line paint before the solver takes the thread
  await new Promise((r) => setTimeout(r, 30));
  if (!loading.isConnected) return;

  const st = arena.settings.attacker.normal;
  const sol = solved(arena, st);
  const cell = (a: string, d: string) => sim.grid.find((b) => b.attacker === a && b.defender === d)!;
  const kinds = [...new Set(sim.grid.map((b) => b.attacker))];
  const nn = cell('nash', 'nash');
  const levels = ['easy', 'normal', 'hard', 'learned'];
  const ladder = (role: string) => levels.map((l) => {
    const b = sim.ladder.find((x) => x.role === role && x.difficulty === l)!;
    return one(role === 'attacker' ? b.attackerWin : 100 - b.attackerWin);
  });
  const share = (m: Record<string, number>) => Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: NAME[k]!, value: one(v) }));
  const ex = sim.exploit;
  const hard = ex.cpus.indexOf('nash');
  const worstAttackerPlan = ex.attackerPlans.reduce((a, b) => (b.vs[hard]! > a.vs[hard]! ? b : a));
  const worstDefenderPlan = ex.defenderPlans.reduce((a, b) => (b.vs[hard]! < a.vs[hard]! ? b : a));
  const plans = (list: { plan: string; vs: number[] }[], rowW: number, tip: (i: number, j: number) => string) => heatmap({
    rows: list.map((p) => p.plan), cols: ex.cpus.map((c) => CPU[c]!), values: list.map((p) => p.vs), cell: 70, rowW,
    color: (v) => diverging((v - 50) / 50), fmt: (v) => `${Math.round(v)}`, tip,
  });
  const gap = one(sim.hiding.attackerWin - sim.visible.attackerWin);

  root.innerHTML = `
    <div class="an">
    <div class="top-row"><h2>GAME THEORY ANALYSIS</h2><span class="menu-foot" style="margin:0"><button class="btn" id="export">EXPORT FIGURES</button> <button class="btn" id="back">MENU</button></span></div>
    <div class="stack">

      ${win('01_what_kind_of_game.txt', `
        <p class="lead">Two players, one night, twelve rounds. Each round both pick a move in secret. There are no dice: the only unknown is the other player.</p>
        <p>The attacker wins by taking ${st.files} files. The defender wins by filling the trace meter (${st.trace}) or by lasting until 6 AM.
        Files, trace, budget and the clock carry from one round to the next, so every move changes the next position.
        The defender cannot see whether the attacker is inside.</p>
        <p class="theory">In theory terms: a finite-horizon, two-player, zero-sum stochastic game with simultaneous moves and imperfect information.
        If both sides could see everything it can be solved exactly, round by round backwards from 6 AM. This page does that in your browser.</p>`)}

      ${win('02_three_doors.lp', `
        <p class="lead">There are three ways in and each has exactly one lock. So there is no single best door: the best one depends on what the other side is likely to lock.</p>
        <form class="an-pick" id="doors-pick">${select('round', 'ROUND', numbers(1, st.rounds), 1)}${select('trace', 'TRACE', numbers(0, st.trace - 1), 0)}${select('budget', 'DEFENDER BUDGET', numbers(0, arena.budgetMax), st.budget)}</form>
        <div id="doors"></div>
        <p class="theory">In theory terms: a matrix game. It is matching pennies with unequal prizes (one door is quiet, one hands over a file, one gives the most intel),
        so the equilibrium is not one third each. The mixes come from a linear program (minimax).</p>`)}

      ${win('03_steal_or_hide.lp', `
        <p class="lead">Once inside, the question is when to steal and when to hide, against a defender asking when a hunt is worth two budget.</p>
        <form class="an-pick" id="inside-pick">${select('round', 'ROUND', numbers(1, st.rounds), 4)}${select('trace', 'TRACE', numbers(0, st.trace - 1), 3)}
          ${select('budget', 'DEFENDER BUDGET', numbers(0, arena.budgetMax), 2)}${select('files', 'FILES TAKEN', numbers(0, st.files - 1), 0)}${select('backdoor', 'BACKDOOR', [['0', 'no'], ['1', 'yes']], '0')}</form>
        <div id="inside"></div>
        <p class="theory">In theory terms: an inspection game. In a mixed equilibrium each side's odds are fixed by the <b>other</b> side's pay-offs.
        The attacker's odds are whatever leaves the defender nothing to choose between, so they are set by what each defence is worth to the defender.
        The defender's odds are set the same way by what each attack is worth to the attacker. The two tables above show it.
        Turn the clock or the trace and watch both move. When a position is nearly decided, several mixes can be equally good.</p>`)}

      ${win('04_win_chance', `
        <p class="lead">Who time is helping. Each square is the attacker's chance of winning, in %, from that round and trace level.</p>
        <form class="an-pick" id="clock-pick">${select('phase', 'ATTACKER IS', [['inside', 'inside'], ['outside', 'outside']], 'inside')}
          ${select('files', 'FILES TAKEN', numbers(0, st.files - 1), 3)}${select('budget', 'DEFENDER BUDGET', numbers(0, arena.budgetMax), 2)}</form>
        <div id="clock"></div>
        <p class="note">Columns are rounds, midnight on the left. No intel, no backdoor. "&lt;2" means next to no chance: the solver gives a night that runs out with files taken a sliver of credit, so a losing attacker still tries.</p>
        <p class="theory">In theory terms: the value function, found by backward induction over every position.</p>`)}

      ${win('05_what_hiding_is_worth', `
        <p class="lead">${Math.abs(gap) <= Number(error(sim.hiding.games)) ? 'Between two Hard CPUs, hiding makes no measurable difference: the gap is smaller than the error of the simulation.' : `The defender not knowing where you are is worth about ${gap} points to the attacker here.`}</p>
        ${hbars([
          { label: 'all visible', value: one(sim.visible.attackerWin) },
          { label: 'attacker hidden', value: one(sim.hiding.attackerWin) },
        ], { max: 100, color: ATTACKER, unit: '%' })}
        <p class="note">Attacker win rate, Hard against Hard, Normal rules. "All visible" is exact. "Hidden" is simulated over ${sim.hiding.games.toLocaleString()} games (95% error about ${error(sim.hiding.games)} points).</p>
        <p class="theory">How far to trust it: the Hard defender only approximates the hidden game (it keeps a probability for where the attacker is, and treats later rounds as visible),
        and the Hard attacker never acts to exploit being unseen. A sharper attacker could get more out of hiding, a sharper defender could give up less.</p>`)}

      ${win('06_cpu_vs_cpu', `
        <p class="lead">Every CPU against every CPU. Rows attack, columns defend.</p>
        ${wide(heatmap({
          rows: kinds.map((k) => CPU[k]!), cols: kinds.map((k) => CPU[k]!), values: kinds.map((a) => kinds.map((d) => cell(a, d).attackerWin)), cell: 76, rowW: 80,
          color: (v) => diverging((v - 50) / 50), fmt: (v) => `${Math.round(v)}`,
          tip: (i, j) => { const b = cell(kinds[i]!, kinds[j]!); return `${CPU[kinds[i]!]} attacker, ${CPU[kinds[j]!]} defender: attacker ${b.attackerWin}%, caught ${b.caught}%, dawn ${b.timeout}%, ${b.meanRounds} rounds`; },
        }))}
        <p class="note">Attacker win % at Normal rules, ${sim.games.toLocaleString()} games per square (95% error about ${error(sim.games)} points), seed ${sim.seed}.</p>
        <p class="theory">Greedy remembers which moves you repeat and answers them (fictitious play). Normal does that half the time and guesses the other half. Hard plays the equilibrium, so it cannot be read but does not punish as hard.
        Learned was trained against itself.</p>`)}

      ${win('07_difficulty_ladder', `
        <p class="lead">How often a strong player wins at each level.</p>
        ${groupedBars(levels.map((l) => l.toUpperCase()), [
          { name: 'as attacker', color: ATTACKER, values: ladder('attacker') },
          { name: 'as defender', color: DEFENDER, values: ladder('defender') },
        ], { max: 100, unit: '%' })}
        <p class="note">The Hard CPU stands in for the strong player, ${sim.games.toLocaleString()} games per bar.
        Attacker trace limit: ${arena.settings.attacker.easy.trace}, ${arena.settings.attacker.normal.trace}, ${arena.settings.attacker.hard.trace}.
        Defender starting budget: ${arena.settings.defender.easy.budget}, ${arena.settings.defender.normal.budget}, ${arena.settings.defender.hard.budget}. Learned uses the Normal numbers.</p>`)}

      ${win('08_hard_vs_hard', `
        <p class="lead">With the Hard CPU on both sides the attacker wins ${Math.round(nn.attackerWin)}% of nights, and a night lasts ${nn.meanRounds.toFixed(1)} rounds on average.</p>
        ${stack([
          { label: 'stolen', value: nn.attackerWin, color: ATTACKER },
          { label: 'caught', value: nn.caught, color: DARK },
          { label: 'dawn', value: nn.timeout, color: DEFENDER },
        ])}
        ${legend([{ name: `files stolen ${Math.round(nn.attackerWin)}%`, color: ATTACKER }, { name: `caught ${Math.round(nn.caught)}%`, color: DARK }, { name: `held until 6 AM ${Math.round(nn.timeout)}%`, color: DEFENDER }])}
        <p class="step-label" style="margin-top:16px">HOW MANY ROUNDS A NIGHT LASTS</p>
        <div class="an-small">${histogram(nn.lengthHistogram, DEFENDER)}</div>
        <p class="note">${nn.entriesPerGame} break-ins and ${nn.evictionsPerGame} evictions in an average night.</p>`)}

      <div class="grid2">
        ${win('09a_attacker_moves', `
          <p class="lead">What the Hard attacker actually does.</p>
          ${hbars(share(nn.attackShare), { max: 100, color: ATTACKER, unit: '%' })}
          <p class="note">Share of all rounds in Hard against Hard.</p>`)}
        ${win('09b_defender_moves', `
          <p class="lead">What the Hard defender actually does.</p>
          ${hbars(share(nn.defenseShare), { max: 100, color: DEFENDER, unit: '%' })}
          <p class="note">Share of all rounds in Hard against Hard.</p>`)}
      </div>

      ${win('10_fixed_plans', `
        <p class="lead">Can you win by doing the same thing every night? Against Hard, the best fixed attack wins ${Math.round(worstAttackerPlan.vs[hard]!)}% ("${worstAttackerPlan.plan}")
        and the best fixed defence wins ${100 - Math.round(worstDefenderPlan.vs[hard]!)}% ("${worstDefenderPlan.plan}").</p>
        <p class="note">Both tables show the attacker's win %. ${sim.probeGames.toLocaleString()} games per square (95% error about ${error(sim.probeGames)} points). Columns are the CPU the plan plays against.</p>
        <div class="grid2">
          <div><p class="step-label">FIXED ATTACK PLANS</p>${plans(ex.attackerPlans, 156, (i, j) => `"${ex.attackerPlans[i]!.plan}" against the ${CPU[ex.cpus[j]!]} defender: attacker wins ${ex.attackerPlans[i]!.vs[j]}%`)}</div>
          <div><p class="step-label">FIXED DEFENCE PLANS</p>${plans(ex.defenderPlans, 172, (i, j) => `${CPU[ex.cpus[j]!]} attacker against "${ex.defenderPlans[i]!.plan}": attacker wins ${ex.defenderPlans[i]!.vs[j]}%`)}</div>
        </div>
        <p class="theory">In theory terms: exploitability. A predictable player gives up whatever the best answer to them is worth.
        "Careful" plans lay low when the trace is within 3 of the limit.</p>`)}

      ${win('11_learned_policy.json', `
        <p class="lead">What the Learned CPU picked up by playing itself ${learned.games.toLocaleString()} times. Choose a situation.</p>
        <div class="grid2">
          <div><p class="step-label">AS ATTACKER</p>
            <form class="an-pick" id="la-pick">${select('place', 'PLACE', [['outside', 'outside'], ['inside', 'inside'], ['inside+', 'inside, backdoor']], 'inside')}
              ${select('room', 'TRACE LEFT', bands('room'), 2)}${select('files', 'FILES', bands('files'), 0)}${select('budget', 'THEIR BUDGET', bands('budget'), 1)}${select('time', 'ROUND', bands('time'), 0)}</form>
            <div id="la"></div></div>
          <div><p class="step-label">AS DEFENDER</p>
            <form class="an-pick" id="ld-pick">${select('belief', 'ATTACKER IS', bands('belief'), 2)}
              ${select('room', 'TRACE LEFT', bands('room'), 2)}${select('files', 'FILES', bands('files'), 0)}${select('budget', 'BUDGET', bands('budget'), 1)}${select('time', 'ROUND', bands('time'), 0)}</form>
            <div id="ld"></div></div>
        </div>
        <p class="theory">In theory terms: regret matching (Hart and Mas-Colell, 2000). After every round each side asks how much better each other move would have done,
        and leans toward the ones it regrets not playing. Situations are grouped coarsely, which is why it is weaker than solving the game outright.</p>`)}
    </div>
    </div>`;
  root.querySelector('#back')!.addEventListener('click', back);
  picker(root, 'doors', (v) => doors(sol, st, v));
  picker(root, 'inside', (v) => inside(sol, st, v));
  picker(root, 'clock', (v) => clockMap(sol, st, v));
  picker(root, 'la', (v) => learnedMix(v, 'attacker'));
  picker(root, 'ld', (v) => learnedMix(v, 'defender'));
  attachTooltips(root.querySelector<HTMLElement>('.an')!);
  const btn = root.querySelector<HTMLButtonElement>('#export')!;
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    const n = await exportFigures(root, (done, total) => (btn.textContent = `EXPORTING ${done}/${total}`));
    btn.textContent = import.meta.env.DEV ? `SAVED ${n} TO report/figures` : `DOWNLOADED ${n}`;
    btn.disabled = false;
  });
}

/** Every chart on the page as fig-<window name>[-a|-b].png, with the current pickers. */
async function exportFigures(root: HTMLElement, progress: (done: number, total: number) => void): Promise<number> {
  const jobs: { name: string; svg: SVGSVGElement; legend: Element | null }[] = [];
  root.querySelectorAll('.win').forEach((win) => {
    const svgs = [...win.querySelectorAll<SVGSVGElement>('svg.chart')];
    const base = win.querySelector('.bar span')!.textContent!.replace(/\.\w+$/, '');
    svgs.forEach((svg, i) => {
      const next = svg.nextElementSibling;
      jobs.push({ name: `fig-${base}${svgs.length > 1 ? `-${'abcdefgh'[i]}` : ''}.png`, svg, legend: next?.classList.contains('legend') ? next : null });
    });
  });
  for (const [i, job] of jobs.entries()) {
    progress(i, jobs.length);
    const png = await chartPng(job.svg, job.legend);
    if (import.meta.env.DEV) await fetch(`/__figure?name=${job.name}`, { method: 'POST', body: png });
    else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(png);
      a.download = job.name;
      a.click();
      URL.revokeObjectURL(a.href);
    }
  }
  return jobs.length;
}
