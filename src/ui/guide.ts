// Teaching layer: the briefing, the how-to-play sheet, tap-to-explain help, and the sentence that explains each round.
// Wording lives in copy.ts.
import { website as arena } from '../engine/arenas/website';
import { attackerOptions, filesTaken } from '../engine/engine';
import type { GameState, Role, RoundResult, Settings, TracePart } from '../engine/types';
import { BRIEFING, HELP, REAL, nameOf, type Slide } from './copy';
import { TIPS, proof } from './coach';
import { art } from './scene';

const lockOf = (a: string) => arena.attackers.find((x) => x.id === a)!.lock;
/** Attacks a defence stops, from the rules data. */
export const stops = (d: string) => arena.attackers.filter((a) => a.lock === d).map((a) => a.id);

const ico = (id: string) => `<img src="${art(id)}" alt="">`;

/** Every attack beside its lock: the whole matching rule in one picture. */
export function lockTable(): string {
  const row = (id: string, by: string[]) => `<div class="pair"><span class="a">${ico(id)}<b>${nameOf(id)}</b></span><i>is stopped by</i>${by.map((d) => `<span class="d">${ico(d)}<b>${nameOf(d)}</b></span>`).join('<i>or</i>')}</div>`;
  const group = (label: string, phase: 'outside' | 'inside') =>
    `<div><p class="step-label">${label}</p>${attackerOptions(arena, phase).filter((a) => a !== arena.layLow).map((a) => {
      const l = lockOf(a);
      return row(a, [...(l ? [l] : []), ...(phase === 'inside' ? [arena.hunt] : [])]);
    }).join('')}</div>`;
  return `<div class="pairs">${group('OUTSIDE', 'outside')}${group('INSIDE', 'inside')}</div>`;
}

const pips = (n: number, on: number, cls: string, ghost = 0) =>
  `<span class="pips ${cls}">${Array.from({ length: n }, (_, i) => `<i class="${i < on ? 'on' : i < on + ghost ? 'ghost' : ''}"></i>`).join('')}</span>`;

function slideArt(kind: Slide['kind'], role: Role): string {
  if (kind === 'goal') return `<div class="flow">${ico('thief-1')}<i>&rarr;</i>${['A6', 'A4', 'A3'].map(ico).join('')}<i>&rarr;</i>${ico('db')}</div>`;
  if (kind === 'locks') return `<div class="flow pairrow">${[['A6', 'D6'], ['A4', 'D2'], ['A3', 'D3']].map(([a, d]) => `<span>${ico(a!)}<i>&times;</i>${ico(d!)}</span>`).join('')}</div>`;
  if (kind === 'trace') return `<div class="flow col">${pips(12, 4, 'trace', 3)}<small>Phishing 1, monitored 2: trace goes from 4 to 7</small></div>`;
  return `<div class="flow">${ico(role === 'attacker' ? 'thief-hide' : 'guard-1')}<i>${role === 'attacker' ? 'or' : '&rarr;'}</i>${ico(role === 'attacker' ? 'A9' : 'thief-fall')}</div>`;
}

/** Full-screen, one idea per slide; Enter or click moves on, Esc skips. */
export function briefing(root: HTMLElement, role: Role, done: () => void, back: () => void, last = 'START THE NIGHT') {
  const slides = BRIEFING[role];
  let i = 0;
  root.innerHTML = `<div class="brief"><div class="brief-card" id="card"></div>
    <div class="brief-foot"><div class="dots">${slides.map(() => '<i></i>').join('')}</div>
    <span class="menu-foot" style="margin:0"><button class="btn" id="prev">BACK</button><button class="btn" id="skip">SKIP</button><button class="btn primary" id="next">NEXT</button></span></div></div>`;
  const card = root.querySelector<HTMLElement>('#card')!;
  const next = root.querySelector<HTMLButtonElement>('#next')!;
  const show = () => {
    const s = slides[i]!;
    card.innerHTML = `${slideArt(s.kind, role)}<p class="step-label">${role.toUpperCase()} · ${i + 1} / ${slides.length}</p>
      <h2>${s.title}</h2>${s.lines.map((l, k) => `<p style="animation-delay:${180 + k * 260}ms">${l}</p>`).join('')}`;
    card.classList.remove('in');
    void card.offsetWidth;
    card.classList.add('in');
    root.querySelectorAll('.dots i').forEach((d, k) => d.classList.toggle('on', k <= i));
    next.textContent = i === slides.length - 1 ? last : 'NEXT';
  };
  const finish = () => { removeEventListener('keydown', key); done(); };
  const leave = () => { removeEventListener('keydown', key); back(); };
  const step = (d: number) => {
    if (i + d >= slides.length) return finish();
    if (i + d < 0) return leave();
    i += d;
    show();
  };
  const key = (e: KeyboardEvent) => {
    // left by the browser's Back button: stop listening
    if (!card.isConnected) return removeEventListener('keydown', key);
    if (e.key === 'Enter' || e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'Escape') finish();
  };
  addEventListener('keydown', key);
  next.addEventListener('click', () => step(1));
  root.querySelector('#prev')!.addEventListener('click', () => step(-1));
  root.querySelector('#skip')!.addEventListener('click', finish);
  show();
}

const tipList = (role: Role) => `<ul class="coach">${TIPS[role].map((t) => `<li><b>${t.title}</b><span>${t.text}</span><small>${proof(role, t.habit)}</small></li>`).join('')}</ul>`;

function rulesBody(st: Settings): string {
  return `<ol class="rules">
      <li><b>Both sides choose in secret,</b> then both moves happen. There is no luck: the two moves decide everything.</li>
      <li><b>The attacker wins</b> with ${st.files} files. <b>The defender wins</b> when trace reaches ${st.trace}, or at 6 AM.</li>
      <li><b>Every attack has one lock.</b> If the defender chose it, the attack is stopped.</li>
      <li><b>Trace</b> is the number on the card, +${arena.stoppedTrace} if stopped, +${arena.watchedTrace} if monitored. Lay Low takes 3 off.</li>
      <li><b>The attacker sees</b> each defence after the round. <b>The defender sees</b> only what it stops, watches or is flooded by.</li>
    </ol>
    ${lockTable()}`;
}
const realLife = () => `<dl class="real">${Object.entries(REAL).map(([id, t]) => `<div>${ico(id)}<dt>${nameOf(id)}</dt><dd>${t}</dd></div>`).join('')}</dl>`;

/** How to play, off the main menu: the rules, tips for each side, and what the moves are in real life. */
export function howToPlay(root: HTMLElement, brief: (role: Role) => void, play: () => void, back: () => void) {
  root.innerHTML = `<div class="setup"><button class="link back" id="back">&lsaquo; BACK</button>
    <div class="win"><div class="bar"><span>how_to_play.txt</span></div><div class="body">
    <p class="step-label">THE RULES, ALL FIVE</p>${rulesBody(arena.settings.attacker.normal)}
    <div class="menu-foot" style="margin:0 0 20px"><button class="btn" data-brief="attacker">60-SECOND INTRO: ATTACKER</button><button class="btn" data-brief="defender">60-SECOND INTRO: DEFENDER</button></div>
    <div class="grid2"><div><p class="step-label">TIPS FOR THE ATTACKER</p>${tipList('attacker')}</div><div><p class="step-label">TIPS FOR THE DEFENDER</p>${tipList('defender')}</div></div>
    <p class="step-label" style="margin-top:20px">WHAT THESE ARE IN REAL LIFE</p>${realLife()}
    <button class="btn primary" id="play">PLAY</button></div></div></div>`;
  root.querySelectorAll<HTMLElement>('[data-brief]').forEach((b) => b.addEventListener('click', () => brief(b.dataset.brief as Role)));
  root.querySelector('#play')!.addEventListener('click', play);
  root.querySelector('#back')!.addEventListener('click', back);
}

/** All the rules on one sheet, over the match. */
export function rulesSheet(st: Settings, role: Role) {
  const d = document.createElement('dialog');
  d.className = 'sheet win';
  d.innerHTML = `<div class="bar"><span>how_to_play.txt</span><button class="btn" autofocus>CLOSE</button></div><div class="body">
    ${rulesBody(st)}
    <p class="step-label">TIPS</p>${tipList(role)}
    <p class="step-label" style="margin-top:16px">WHAT THESE ARE IN REAL LIFE</p>${realLife()}
    <button class="btn primary">BACK TO THE GAME</button></div>`;
  document.body.append(d);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target === d || (e.target as Element).closest('.btn')) d.close(); });
  d.showModal();
}

/** Tap a "?" to get a callout box next to it; tap anywhere else to close. */
export function attachHelp(root: HTMLElement) {
  const pop = document.createElement('div');
  pop.className = 'callout';
  pop.hidden = true;
  root.append(pop);
  root.addEventListener('click', (e) => {
    const q = (e.target as Element).closest<HTMLElement>('[data-help]');
    if (!q) return void (pop.hidden = true);
    pop.innerHTML = HELP[q.dataset.help!] ?? '';
    pop.hidden = false;
    const r = q.getBoundingClientRect();
    pop.style.top = `${r.bottom + scrollY + 8}px`;
    pop.style.left = `${Math.max(8, Math.min(r.left + scrollX - 12, scrollX + innerWidth - pop.offsetWidth - 12))}px`;
  });
}

const CAUSE: Record<TracePart['why'], (r: RoundResult) => string> = {
  move: (r) => nameOf(r.attack), stopped: () => 'stopped', watched: () => 'monitored', cooled: () => 'trail cooled',
};
/** The trace change as named parts: "+2 SQL Injection" "+1 stopped". */
export const causes = (r: RoundResult) => r.traceParts.map((p) => ({ n: p.n, why: CAUSE[p.why](r) }));

export interface Verdict { stamp: string; tone: 'hit' | 'good' | 'quiet'; text: string }
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** What happened and why, in one or two sentences, from the attacker's chair. */
export function attackerVerdict(r: RoundResult, after: GameState): Verdict {
  const a = nameOf(r.attack), d = nameOf(r.defense), id = r.attack;
  if (r.hunt === 'evicted') return { stamp: 'THROWN OUT', tone: 'good', text: `They hunted while you were moving. ${a} never happened, and you are back on the street.` };
  if (r.stopped) return { stamp: 'STOPPED', tone: 'good', text: `${d} is the lock for ${a}.` };
  const gain = [
    r.entered ? 'you are inside' : '', r.filesDelta ? `you took ${plural(r.filesDelta, 'file')}` : '', r.intelDelta ? `you gained ${r.intelDelta} intel` : '',
    r.drained ? `they lost ${r.drained} budget` : '', id === 'A9' && after.backdoor ? 'from next round, a hunt will find it instead of you' : '',
  ].filter(Boolean).join(' and ');
  if (r.hunt === 'backdoor-burned') return { stamp: 'CLOSE', tone: 'hit', text: `They hunted and found your backdoor instead of you. It is gone, but ${gain || 'you are still inside'}.` };
  if (r.stopped === null) return { stamp: 'HIDDEN', tone: 'quiet', text: r.hunt && r.phaseBefore === 'inside' ? 'They hunted and walked right past you.' : `You kept still. They played ${d}.` };
  const why = r.defense === arena.save ? 'They were saving up' : r.defense === 'D1' ? 'They were only watching' : r.defense === arena.hunt ? 'They hunted an empty building' : `They chose ${d}, which does not stop ${a}`;
  return { stamp: r.entered ? 'YOU ARE IN' : 'IT WORKED', tone: 'hit', text: `${why}${gain ? `: ${gain}` : id === 'A5' ? ', and there was no budget left to drain' : id === 'A1' || id === 'A2' ? ', but you already know all there is to know' : ''}.` };
}

/** The same round from the defender's chair, using only what the defender saw. */
export function defenderVerdict(r: RoundResult, fits: string[], emptied = false): Verdict {
  const d = nameOf(r.defense), a = nameOf(r.attack);
  if (r.hunt === 'evicted') return { stamp: 'THROWN OUT', tone: 'good', text: `You caught them inside, in the middle of ${a}. They are back on the street.` };
  if (r.stopped) return { stamp: 'STOPPED', tone: 'good', text: `${a} ran into ${d}.` };
  if (r.hunt === 'backdoor-burned') return { stamp: 'BACKDOOR FOUND', tone: 'hit', text: `You burned their backdoor, but not them. They are inside${r.filesDelta ? ` and took ${plural(r.filesDelta, 'file')}` : ''}.` };
  if (r.attackSeen && r.defense === 'D1') {
    if (r.stopped === null) return { stamp: 'SEEN', tone: 'quiet', text: `They are ${r.phaseBefore}, lying low.` };
    return { stamp: 'SEEN', tone: r.entered || r.filesDelta ? 'hit' : 'quiet', text: `${a}${r.entered ? ': they are inside now' : r.phaseBefore === 'inside' ? ', from inside' : ', from the street'}${r.filesDelta ? `, and ${plural(r.filesDelta, 'file')} gone` : ''}.` };
  }
  if (r.drained) return { stamp: 'FLOODED', tone: 'hit', text: `A DoS Flood cost you ${r.drained} budget. They are on the street.` };
  const hunt = r.hunt ? 'Your hunt found nothing: they are outside, or lying low. ' : '';
  if (r.filesDelta) return { stamp: `${plural(r.filesDelta, 'FILE').toUpperCase()} GONE`, tone: 'hit', text: `${hunt}${fits.length === 1 ? `That was ${nameOf(fits[0]!)}${fits[0] === 'A8' && r.filesDelta > 2 && !emptied ? `: 2 files, and ${r.filesDelta - 2} more for what they know about your network` : ''}. ` : ''}They are inside.` };
  if (r.traceDelta <= 0) return { stamp: 'QUIET', tone: 'quiet', text: r.hunt ? 'Your hunt found nothing, and nobody left a trace: they are lying low.' : r.traceDelta < 0 ? 'The trail is cooling: they are lying low.' : 'No new trace: they are lying low.' };
  if (fits.length === 1) {
    const inside = arena.attackers.find((x) => x.id === fits[0])!;
    return { stamp: 'WORKED IT OUT', tone: inside.enter ? 'hit' : 'quiet', text: `${hunt}You did not see it, but only ${nameOf(fits[0]!)} fits a trace of +${r.traceDelta} here${inside.enter ? ': they are inside now' : ''}.` };
  }
  return { stamp: 'SOMETHING MOVED', tone: 'quiet', text: `${hunt}Trace rose by ${r.traceDelta} and ${d} did not stop it. It could be:` };
}

/** What choosing this card can lead to, before you commit to it. */
export function preview(role: Role, id: string, s: GameState, st: Settings): string {
  if (role === 'defender') {
    const d = arena.defenders.find((x) => x.id === id)!;
    const left = Math.min(arena.budgetMax, s.budget - d.cost + arena.income);
    const what = d.kind === 'lock' ? `Stops ${stops(id).map(nameOf).join(' and ')}, nothing else.`
      : d.kind === 'watch' ? 'Stops nothing. You see the move and where they are.'
        : d.kind === 'hunt' ? 'Only works if they are inside and moving.' : 'Stops nothing.';
    return `<b>If you pick ${d.name}:</b> ${what[0]!.toLowerCase()}${what.slice(1)} Budget next round: ${left}.`;
  }
  const a = arena.attackers.find((x) => x.id === id)!;
  if (id === arena.layLow) return `<b>If you pick Lay Low:</b> trace ${s.trace} &rarr; ${Math.max(0, s.trace + a.trace)}. Nothing can stop it.`;
  const t = (n: number) => `${Math.min(st.trace, s.trace + n)}${s.trace + n >= st.trace ? ' (caught)' : ''}`;
  const files = filesTaken(a, s.intel);
  const stop = [...(a.lock ? [nameOf(a.lock)] : []), ...(s.phase === 'inside' && !s.backdoor ? [nameOf(arena.hunt)] : [])].join(' or ');
  return `<b>If you pick ${a.name}:</b> works: ${files ? `files ${s.files} &rarr; ${Math.min(st.files, s.files + files)}, ` : ''}trace ${s.trace} &rarr; ${t(a.trace)}. ${stop ? `Stopped by ${stop}: trace ${t(a.trace + arena.stoppedTrace)}. ` : ''}${s.backdoor ? 'A hunt burns your backdoor, not you. ' : ''}Monitored: ${t(a.trace + arena.watchedTrace)}.`;
}
