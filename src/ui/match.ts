import { website as arena } from '../engine/arenas/website';
import { affordable, attackerOptions, filesTaken, newGame, resolveRound } from '../engine/engine';
import { attackerView, belief, defenderRound, defenderView, hiddenStage, insideBelief, makeAttackerCpu, makeDefenderCpu, type CpuKind } from '../engine/cpu';
import { makeRng } from '../engine/rng';
import type { GameState, Role, RoundResult } from '../engine/types';
import { DOES, clock, nameOf } from './copy';
import { attachHelp, attackerVerdict, causes, defenderVerdict, preview, rulesSheet, stops } from './guide';
import { tipFor } from './coach';
import { Scene, art, type Look } from './scene';
import { settingsFor, type Level } from './store';

export interface MatchSetup { role: Role; level: Level }
const CPU: Record<Level, CpuKind> = { easy: 'random', normal: 'half', hard: 'nash', learned: 'trained' };

const help = (k: string) => `<button class="q" data-help="${k}" aria-label="What is this?">?</button>`;
const img = (id: string) => `<img src="${art(id)}" alt="">`;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** A row of countable pips. `ghost` marks what the hovered move would add. */
const pips = (total: number, on: number, cls: string) =>
  `<span class="pips ${cls}" data-on="${on}">${Array.from({ length: total }, (_, i) => `<i${i < on ? ' class="on"' : ''}></i>`).join('')}</span>`;

export function startMatch(root: HTMLElement, setup: MatchSetup, tipNo: number, onEnd: (history: RoundResult[]) => void, onQuit: () => void) {
  const { role, level } = setup;
  const st = settingsFor(role, level);
  const rng = makeRng((Date.now() ^ (Math.random() * 2 ** 31)) >>> 0);
  const cpuAtt = role === 'defender' ? makeAttackerCpu(CPU[level], arena, st) : null;
  const cpuDef = role === 'attacker' ? makeDefenderCpu(CPU[level], arena, st) : null;
  let state = newGame(st);
  const history: RoundResult[] = [];
  let busy = false;
  let hiding = false;

  document.body.className = role === 'attacker' ? 'dark' : 'light';
  root.innerHTML = `
    <div class="stage" data-role="${role}">
      <div class="top-row">
        <h2>${role === 'attacker' ? 'YOU ARE BREAKING IN' : 'YOU ARE ON GUARD'}</h2>
        <div class="night" id="night"></div>
        <span class="menu-foot" style="margin:0"><button class="btn" id="help">? RULES</button><button class="btn" id="quit">QUIT</button></span>
      </div>
      <div class="race" id="race"></div>
      <div class="scene-wrap" id="scene"></div>
      <div class="reveal" id="reveal" aria-live="polite"></div>
      <p class="hint" id="hint"></p>
      <div class="actions" id="actions"></div>
    </div>`;
  const $ = (id: string) => root.querySelector(`#${id}`)! as HTMLElement;
  const scene = new Scene($('scene'), role);

  /** What this seat may see of a state. */
  const look = (s: GameState, h: RoundResult[], hid: boolean): Look => {
    if (role === 'attacker') return { place: s.phase, files: s.files, hiding: hid, backdoor: s.backdoor };
    const p = insideBelief(arena, st, defenderView(s, h));
    return { place: p > 0.999 ? 'inside' : p < 0.001 ? 'outside' : p, files: s.files, hiding: false, backdoor: false };
  };

  function renderNight() {
    const t = Math.min(state.round, st.rounds);
    $('night').innerHTML = `<b>${clock(t)}</b><span class="hours">${Array.from({ length: st.rounds }, (_, i) => `<i class="${i + 1 < t ? 'past' : i + 1 === t ? 'now' : ''}"></i>`).join('')}</span><small>${st.rounds - t + 1 === 1 ? 'last round' : `${st.rounds - t + 1} rounds to dawn`} ${help('CLOCK')}</small>`;
  }

  function renderRace(files = state.files, trace = state.trace) {
    const mine = role === 'attacker';
    $('race').innerHTML = `
      <div class="track files"><div class="k"><b>FILES STOLEN</b> ${help('FILES')}${!mine && !state.winner && danger() ? '<span class="danger">one more steal could finish it</span>' : `<span>${files} &middot; ${mine ? 'you win' : 'they win'} at ${st.files}</span>`}</div>${pips(st.files, files, 'files')}</div>
      <div class="track trace"><div class="k"><b>TRACE</b> ${help('TRACE')}<span>${trace} &middot; ${mine ? 'caught' : 'you catch them'} at ${st.trace}</span></div>${pips(st.trace, trace, 'trace')}</div>
      <div class="track small"><div class="k"><b>${mine ? 'THEIR BUDGET' : 'BUDGET'}</b> ${help('BUDGET')}</div>${pips(arena.budgetMax, state.budget, 'coin')}</div>
      ${mine ? `<div class="track small"><div class="k"><b>INTEL</b> ${help('INTEL')}</div>${pips(arena.intelMax, state.intel, 'intel')}</div>` : ''}`;
  }

  /** Trace moves one named cause at a time, so the sum is never a mystery. */
  async function countTrace(r: RoundResult, from: number) {
    let at = from;
    const chips = $('reveal').querySelectorAll<HTMLElement>('.cause');
    const row = () => $('race').querySelectorAll('.pips.trace i');
    for (const [i, p] of r.traceParts.entries()) {
      chips[i]?.classList.add('in');
      const step = Math.sign(p.n);
      for (let k = 0; k < Math.abs(p.n); k++) {
        if (step > 0) row()[at]?.classList.add('on', 'new');
        else row()[at - 1]?.classList.remove('on');
        at = Math.max(0, Math.min(st.trace, at + step));
        await sleep(110);
        if (!root.isConnected) return;
      }
    }
  }

  /** The defender's version of "wins if it works": said only when one more steal could end the night. */
  function danger(): boolean {
    const hs = belief(arena, st, defenderView(state, history)).filter((h) => h.phase === 'inside' && h.p > 0.01);
    const steal = arena.attackers.find((a) => a.intelBonus)!;
    const worst = Math.max(0, ...hs.map((h) => filesTaken(steal, h.intel)));
    return worst > 0 && state.files + worst >= st.files;
  }

  function renderActions() {
    const mine = role === 'attacker';
    const ids = mine ? attackerOptions(arena, state.phase) : arena.defenders.map((d) => d.id);
    const ok = mine ? ids : affordable(arena, state.budget);
    $('actions').style.setProperty('--n', `${ids.length}`);
    $('actions').innerHTML = ids.map((id, i) => {
      let foot: string, flag = '';
      if (mine) {
        const a = arena.attackers.find((x) => x.id === id)!;
        const files = filesTaken(a, state.intel);
        const locks = [...(a.lock ? [a.lock] : []), ...(state.phase === 'inside' && !state.backdoor && id !== arena.layLow ? [arena.hunt] : [])];
        if (a.trace > 0 && state.trace + a.trace >= st.trace && state.files + files < st.files) flag = 'FILLS YOUR TRACE';
        else if (files && state.files + files >= st.files) flag = 'WINS IF IT WORKS';
        else if (a.trace > 0 && state.trace + a.trace + arena.stoppedTrace >= st.trace) flag = 'CAUGHT IF STOPPED';
        foot = `<span class="num trace">${a.trace > 0 ? '+' : ''}${a.trace} trace</span>${files && id === 'A8' ? `<span class="num files">+${files} files</span>` : ''}<span class="stops">${locks.length ? `stopped by ${locks.map((l) => `<span>${img(l)}${nameOf(l)}</span>`).join('')}` : 'nothing stops it'}</span>`;
      } else {
        const d = arena.defenders.find((x) => x.id === id)!;
        const s = stops(id);
        foot = `<span class="num coin">${d.cost ? `${d.cost} budget` : 'free'}</span><span class="stops">${s.length ? `stops ${s.map((l) => `<span>${img(l)}${nameOf(l)}</span>`).join('')}` : d.kind === 'hunt' ? 'stops anything inside' : 'stops nothing'}</span>`;
      }
      const does = id === 'A8' ? `Steal ${filesTaken(arena.attackers.find((x) => x.id === id)!, state.intel)} files` : DOES[id]!;
      return `<button class="act" style="--i:${i}" data-id="${id}" ${ok.includes(id) && !state.winner ? '' : 'disabled'}><kbd>${i + 1}</kbd>${img(id)}<b>${nameOf(id)}</b><span class="does">${does}</span>${foot}${flag ? `<em class="flag">${flag}</em>` : ''}</button>`;
    }).join('');
    $('hint').innerHTML = mine
      ? state.phase === 'inside' ? '<b>You are inside.</b> Empty the vault, and watch for a hunt.' : '<b>You are outside.</b> Pick a door they have not locked.'
      : danger() ? '<b>Pick one.</b> Only Encryption or a Threat Hunt stops a steal.' : '<b>Pick one.</b> What will they try next?';
  }

  // Hovering or focusing a card previews it: words in the hint line, pips on the trace, the guarded spot in the scene.
  function show(id: string | null) {
    if (busy) return;
    root.querySelectorAll('.pips i.ghost, .pips i.fade').forEach((p) => p.classList.remove('ghost', 'fade'));
    if (role === 'defender') scene.guard(id);
    if (!id) return;
    $('hint').innerHTML = preview(role, id, state, st);
    if (role !== 'attacker') return;
    const a = arena.attackers.find((x) => x.id === id)!;
    const mark = (cls: string, at: number, n: number, name: string) => {
      const row = root.querySelectorAll(`.pips.${cls} i`);
      for (let k = 0; k < Math.abs(n); k++) row[n > 0 ? at + k : at - 1 - k]?.classList.add(name);
    };
    mark('trace', state.trace, a.trace, a.trace > 0 ? 'ghost' : 'fade');
    mark('files', state.files, filesTaken(a, state.intel), 'ghost');
  }

  /** Every attack that could have produced what the defender just saw. */
  function fits(before: GameState, r: RoundResult): string[] {
    const saw = JSON.stringify(defenderRound(r));
    const { types } = hiddenStage(arena, st, defenderView(before, history.slice(0, -1)));
    const ids = new Set(types.flatMap((t) => t.rows.filter((a) => {
      const o = resolveRound(arena, st, { ...before, phase: t.h.phase, backdoor: t.h.backdoor, intel: t.h.intel }, a, r.defense);
      return JSON.stringify(defenderRound(o.result)) === saw;
    })));
    return arena.attackers.map((a) => a.id).filter((a) => ids.has(a));
  }

  async function play(mine: string) {
    if (busy || state.winner) return;
    show(null);
    busy = true;
    root.querySelector('.stage')!.classList.add('busy');
    root.querySelectorAll<HTMLButtonElement>('.act').forEach((b) => { b.disabled = true; b.classList.toggle('picked', b.dataset.id === mine); });
    const a = role === 'attacker' ? mine : cpuAtt!(attackerView(state, history), rng);
    const d = role === 'defender' ? mine : cpuDef!(defenderView(state, history), rng);
    const before = state;
    const lookBefore = look(before, history, hiding);
    const { state: after, result: r } = resolveRound(arena, st, state, a, d);
    history.push(r);
    state = after;
    hiding = a === arena.layLow;
    const lookAfter = look(after, history, hiding);
    const seen = role === 'attacker' || r.attackSeen;
    // Seeing the attack means knowing where it came from, so the scene starts from there.
    const from: Look = role === 'defender' && seen ? { ...lookBefore, place: r.phaseBefore } : lookBefore;

    const candidates = role === 'defender' && !seen ? fits(before, r) : [];
    const v = role === 'attacker' ? attackerVerdict(r, after) : defenderVerdict(r, candidates, after.files >= st.files);
    const cost = arena.defenders.find((x) => x.id === d)!.cost;
    const side = (who: string, id: string | null) => `<div class="card-flip ${who === 'YOU' ? 'you' : 'them'}"><small>${who}${id === d ? ` &middot; ${cost ? `${cost} budget` : 'free'}` : ''}</small>${id ? `${img(id)}<b>${nameOf(id)}</b>` : '<span class="unseen">?</span><b>Not seen</b>'}</div>`;
    const parts = seen ? causes(r) : r.traceDelta ? [{ n: r.traceDelta, why: r.traceDelta > 0 ? 'unseen move' : 'trail cooled' }] : [];
    $('reveal').className = `reveal ${v.tone}`;
    $('reveal').innerHTML = `${side('YOU', mine)}${side('THEM', role === 'attacker' ? d : seen ? a : null)}
      <div class="verdict"><h3>${v.tone === 'quiet' ? '' : `<i>${(v.tone === 'hit') === (role === 'attacker') ? '&#10003;' : '&#10007;'}</i> `}${v.stamp}</h3><p>${v.text}${v.text.endsWith(':') ? ` <span class="fits">${candidates.map((x) => `<span>${img(x)}${nameOf(x)}</span>`).join('')}</span>` : ''}</p></div>
      <div class="causes">${parts.map((p) => `<span class="cause"><b>${p.n > 0 ? '+' : ''}${p.n}</b> ${p.why}</span>`).join('')}${parts.length ? '<small>TRACE</small>' : ''}</div>`;
    // on a phone the cards are below the fold: go back up to where it happens
    if ($('race').getBoundingClientRect().top < 0) $('race').scrollIntoView({ behavior: 'smooth' });
    await sleep(500);
    await scene.play({ attack: seen ? a : null, defense: d, stopped: r.stopped === true, hunt: r.hunt, from, to: lookAfter });
    if (!scene.svg.isConnected) return; // left mid-round
    $('reveal').classList.add('done');
    if (seen) await countTrace(r, before.trace);
    else $('reveal').querySelectorAll('.cause').forEach((c) => c.classList.add('in'));
    if (!scene.svg.isConnected) return;
    renderRace();
    renderNight();
    root.querySelector('.stage')!.classList.remove('busy');
    document.body.style.setProperty('--heat', `${Math.min(1, (state.phase === 'inside' && role === 'attacker' ? 0.2 : 0) + state.files / st.files)}`);
    busy = false;
    if (state.winner) {
      $('hint').innerHTML = '';
      $('actions').innerHTML = '<button class="btn primary finish" id="finish">SEE HOW THE NIGHT WENT</button>';
      $('finish').addEventListener('click', () => onEnd(history));
      $('finish').focus();
    } else renderActions();
  }

  $('actions').addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('.act');
    if (b && !b.disabled) void play(b.dataset.id!);
  });
  for (const [on, off] of [['pointerover', 'pointerout'], ['focusin', 'focusout']] as const) {
    $('actions').addEventListener(on, (e) => show((e.target as Element).closest<HTMLElement>('.act')?.dataset.id ?? null));
    $('actions').addEventListener(off, () => show(null));
  }
  const key = (e: KeyboardEvent) => {
    if (!scene.svg.isConnected) return removeEventListener('keydown', key);
    if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
    root.querySelectorAll<HTMLButtonElement>('.act')[+e.key - 1]?.click();
  };
  addEventListener('keydown', key);
  $('help').addEventListener('click', () => rulesSheet(st, role));
  $('quit').addEventListener('click', onQuit);

  renderNight();
  renderRace();
  renderActions();
  scene.rest(look(state, history, false));
  const tip = tipFor(role, level, tipNo);
  $('reveal').className = 'reveal quiet';
  $('reveal').innerHTML = `<div class="verdict"><h3>MIDNIGHT</h3><p>${role === 'attacker'
    ? `Get through a door, then take ${st.files} files before 6 AM. Fill your trace and you are caught.`
    : `Someone is out there. Keep ${st.files} files safe until 6 AM. You see them only when you stop them or watch them.`}</p></div><div class="tip-box"><b>TIP: ${tip.title}</b><p>${tip.text}</p></div>`;
  attachHelp(root);
}
