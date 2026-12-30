import { website as arena } from '../engine/arenas/website';
import type { Difficulty, Role } from '../engine/types';
import type { CpuKind } from '../engine/cpu';
import { solved } from '../engine/solve';
import { END_TEXT, SUBTITLE, TITLE, clock, nameOf } from './copy';
import type { MatchEnd, MatchSetup } from './match';
import { art } from './scene';

const BOOT = [
  'BIOS 1.0 .......... ok',
  'mounting /arenas .. 1 found',
  'loading website ... ok',
  'opponent cpu ...... armed',
];

type Level = Difficulty | 'learned';

/** Battlegrounds still to build: shown locked so the menu reads as a game with more to come. */
const SOON = [
  { name: 'BANK SERVER', icons: ['db', 'fw'], blurb: 'Accounts and transfers, watched by a fraud team.' },
  { name: 'HOSPITAL NETWORK', icons: ['staff', 'db'], blurb: 'Patient records on machines that can never go offline.' },
  { name: 'POWER GRID', icons: ['net', 'fw'], blurb: 'Old control systems that were never meant to be online.' },
  { name: 'CLOUD STARTUP', icons: ['web', 'net'], blurb: 'Everything rented, and the keys left in a config file.' },
];
const LEVELS: Level[] = ['easy', 'normal', 'hard', 'learned'];
export const LEVEL_SETUP: Record<Level, { settings: Difficulty; cpu: CpuKind }> = {
  easy: { settings: 'easy', cpu: 'easy' },
  normal: { settings: 'normal', cpu: 'greedy' },
  hard: { settings: 'hard', cpu: 'nash' },
  learned: { settings: 'normal', cpu: 'trained' },
};

const DIFF_TEXT: Record<Role, Record<Level, string>> = {
  attacker: {
    easy: 'Room for 14 trace. The defender guesses at random.',
    normal: 'Room for 12 trace. The defender learns what you repeat.',
    hard: 'Room for 10 trace. The defender plays the equilibrium: no habit to exploit.',
    learned: 'Normal rules. The defender taught itself by playing itself.',
  },
  defender: {
    easy: 'Start with 4 budget. The attacker is careless.',
    normal: 'Start with 2 budget. The attacker learns what you repeat.',
    hard: 'Start with 1 budget. The attacker plays the equilibrium: no habit to exploit.',
    learned: 'Normal rules. The attacker taught itself by playing itself.',
  },
};

/** Full-screen boot scene. Any key or a click moves on. */
export function title(root: HTMLElement, next: () => void) {
  root.innerHTML = `<div class="title-screen"><div class="ts-bg" style="background-image:url(${import.meta.env.BASE_URL}art/menu.jpg)"></div>
    <div class="ts-copy"><h1 class="title">ATTACKER<br><em>//</em> DEFENDER</h1><p class="note">${SUBTITLE}</p>
    <pre class="boot" id="boot"></pre><p class="press" id="press" hidden>PRESS ENTER <span class="cursor"></span></p></div></div>`;
  const screen = root.querySelector<HTMLElement>('.title-screen')!;
  const bg = root.querySelector<HTMLElement>('.ts-bg')!;
  let line = 0;
  const tick = setInterval(() => {
    line++;
    root.querySelector('#boot')!.textContent = BOOT.slice(0, line).join('\n');
    if (line >= BOOT.length) { clearInterval(tick); (root.querySelector('#press') as HTMLElement).hidden = false; }
  }, 240);
  // the scene drifts a little against the pointer, so the old machine feels like it sits in a room
  const drift = (e: PointerEvent) => (bg.style.transform = `scale(1.06) translate(${(e.clientX / innerWidth - 0.5) * -14}px, ${(e.clientY / innerHeight - 0.5) * -10}px)`);
  let gone = false;
  const go = () => {
    if (gone) return;
    gone = true;
    clearInterval(tick);
    removeEventListener('keydown', key);
    removeEventListener('pointermove', drift);
    screen.classList.add('off');
    setTimeout(next, 520);
  };
  const key = (e: KeyboardEvent) => { if (!e.metaKey && !e.ctrlKey && !e.altKey) go(); };
  addEventListener('keydown', key);
  addEventListener('pointermove', drift);
  screen.addEventListener('click', go);
}

/** Battleground, role and difficulty, revealed one step at a time, then start. */
export function menu(root: HTMLElement, onStart: (s: MatchSetup) => void, onAnalysis: () => void, onBack: () => void) {
  const pick: { arena?: string; role?: Role; difficulty?: Level } = {};
  root.innerHTML = `
    <div class="setup">
      <button class="link back" id="back">&lsaquo; BACK</button>
      <div class="win"><div class="bar"><span>new_game.exe</span></div><div class="body">
        <p class="step-label">1. CHOOSE YOUR BATTLEGROUND</p>
        <div class="choices" id="arenas">
          <button class="card" data-v="website"><span class="pics"><img class="wide" src="${art('card-website')}" alt=""></span><b>${arena.name.toUpperCase()}</b><small>One night, three doors, nine files.</small></button>
          ${SOON.map((s) => `<button class="card soon" disabled><span class="pics">${s.icons.map((i) => `<img src="${art(i)}" alt="">`).join('')}</span><b>${s.name} <span class="tag">COMING SOON</span></b><small>${s.blurb}</small></button>`).join('')}
        </div>
        <div id="role-step" hidden>
          <p class="step-label" style="margin-top:18px">2. CHOOSE YOUR SIDE</p>
          <div class="choices two" id="roles">
            <button class="card" data-v="attacker"><span class="pics"><img src="${art('atk')}" alt=""></span><b>ATTACKER</b><small>Break in and steal the files. Every move leaves a trace.</small></button>
            <button class="card" data-v="defender"><span class="pics"><img src="${art('soc')}" alt=""></span><b>DEFENDER</b><small>Keep the vault until dawn. Short on budget, and you cannot see them.</small></button>
          </div>
        </div>
        <div id="diff-step" hidden>
          <p class="step-label" style="margin-top:18px">3. PLAY AGAINST COMPUTER</p>
          <div class="choices four" id="diffs"></div>
        </div>
        <div style="margin-top:18px"><button class="btn primary" id="start" disabled>START</button></div>
      </div></div>
      <div class="menu-foot">
        <button class="link" id="to-analysis">Game theory analysis</button>
      </div>
    </div>`;
  const $ = (id: string) => root.querySelector(`#${id}`)! as HTMLElement;
  const select = (box: HTMLElement, v: string) => box.querySelectorAll('.card').forEach((c) => c.classList.toggle('on', (c as HTMLElement).dataset.v === v));

  const ready = () => (($('start') as HTMLButtonElement).disabled = !(pick.arena && pick.role && pick.difficulty));
  $('arenas').addEventListener('click', (e) => {
    const c = (e.target as HTMLElement).closest('.card') as HTMLElement | null;
    if (!c) return;
    pick.arena = c.dataset.v;
    select($('arenas'), pick.arena!);
    $('role-step').hidden = false;
    $('role-step').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    ready();
  });
  $('roles').addEventListener('click', (e) => {
    const c = (e.target as HTMLElement).closest('.card') as HTMLElement | null;
    if (!c) return;
    pick.role = c.dataset.v as Role;
    select($('roles'), pick.role);
    $('diffs').innerHTML = LEVELS.map((d) =>
      `<button class="card${pick.difficulty === d ? ' on' : ''}" data-v="${d}"><b>${d.toUpperCase()}</b><small>${DIFF_TEXT[pick.role!][d]}</small></button>`).join('');
    $('diff-step').hidden = false;
    $('diff-step').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    ready();
  });
  $('diffs').addEventListener('click', (e) => {
    const c = (e.target as HTMLElement).closest('.card') as HTMLElement | null;
    if (!c) return;
    pick.difficulty = c.dataset.v as Level;
    select($('diffs'), pick.difficulty);
    ready();
    $('start').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  // Attacker Easy faces a defender that picks at random: a newcomer can win it (his call 2026-10-30, SPEC-CHANGES).
  const cpuFor = (r: Role, l: Level): CpuKind => (r === 'attacker' && l === 'easy' ? 'random' : LEVEL_SETUP[l].cpu);
  $('start').addEventListener('click', () => onStart({ role: pick.role!, difficulty: LEVEL_SETUP[pick.difficulty!].settings, cpu: cpuFor(pick.role!, pick.difficulty!), label: pick.difficulty!.toUpperCase() }));
  $('to-analysis').addEventListener('click', onAnalysis);
  $('back').addEventListener('click', onBack);
}

const END_PIC = { stolen: 'end-breach', caught: 'end-caught', timeout: 'end-timeout' } as const;

/** The night as one picture: both moves each round, and the attacker's chance of winning under perfect play. */
function replay(e: MatchEnd): { svg: string; text: string } {
  const st = arena.settings[e.setup.role][e.setup.difficulty];
  const sol = solved(arena, st);
  const odds = e.states.map((s) => 100 * Math.max(0, sol.value(s)));
  const n = e.history.length, W = 980, L = 92, step = (W - L - 10) / Math.max(n, 6), H = 250, top = 48, bottom = 170;
  const x = (i: number) => L + i * step, y = (p: number) => bottom - ((bottom - top) * p) / 100;
  let key = 0;
  e.history.forEach((_, i) => { if (Math.abs(odds[i + 1]! - odds[i]!) > Math.abs(odds[key + 1]! - odds[key]!)) key = i; });
  const cols = e.history.map((r, i) => {
    const cx = x(i) + step / 2;
    return `${i === key ? `<rect class="key" x="${x(i)}" y="0" width="${step}" height="${H}"/>` : ''}
      <text x="${cx}" y="12">${clock(r.round).replace(' AM', '')}</text>
      <image href="${art(r.attack)}" x="${cx - 14}" y="16" width="28" height="28"><title>${nameOf(r.attack)}</title></image>
      <image href="${art(r.defense)}" x="${cx - 14}" y="180" width="28" height="28"><title>${nameOf(r.defense)}</title></image>
      ${r.stopped ? `<rect class="stopped" x="${cx - 17}" y="177" width="34" height="34"/>` : ''}
      <text x="${cx}" y="226">${r.hunt === 'evicted' ? 'thrown out' : r.stopped ? 'stopped' : r.entered ? 'got in' : r.filesDelta ? `${r.filesDelta} files` : r.stopped === null ? 'hid' : ''}</text>
      <text x="${cx}" y="242">${r.traceDelta > 0 ? '+' : ''}${r.traceDelta} trace</text>`;
  }).join('');
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Both moves each round and the attacker's chance of winning">
    ${cols}<line class="mid" x1="${L}" x2="${W - 10}" y1="${y(50)}" y2="${y(50)}"/>
    <text x="44" y="34" class="big">ATTACK</text><text x="44" y="198" class="big">DEFENCE</text>
    <text x="44" y="${y(100) + 12}">thief wins</text><text x="44" y="${y(50) + 4}">even</text><text x="44" y="${y(0)}">guard wins</text>
    <polyline class="line" points="${odds.map((p, i) => `${x(i)},${y(p)}`).join(' ')}"/>
    ${odds.map((p, i) => `<circle class="dot" cx="${x(i)}" cy="${y(p)}" r="4"><title>${Math.round(p)}%</title></circle>`).join('')}</svg>`;
  const k = e.history[key]!;
  const what = k.hunt === 'evicted' ? `a Threat Hunt caught ${nameOf(k.attack)} inside`
    : k.stopped ? `${nameOf(k.defense)} stopped ${nameOf(k.attack)}`
      : k.stopped === null ? `the attacker lay low while the defender played ${nameOf(k.defense)}` : `${nameOf(k.attack)} went through against ${nameOf(k.defense)}`;
  const text = `<b>The round that decided it: ${clock(k.round)}.</b> ${what[0]!.toUpperCase()}${what.slice(1)}. The attacker's chance went from ${Math.round(odds[key]!)}% to ${Math.round(odds[key + 1]!)}%.`;
  return { svg, text };
}

/** Result, then the whole night with nothing hidden. */
export function endScreen(root: HTMLElement, e: MatchEnd, again: () => void, toMenu: () => void, onAnalysis: () => void) {
  const won = e.final.winner === e.setup.role;
  const text = END_TEXT[e.setup.role][e.final.reason!];
  const night = replay(e);
  root.innerHTML = `
    <div class="end-card win"><div class="body">
    <div class="end-split"><img class="end-scene" src="${art(END_PIC[e.final.reason!])}" alt=""><div>
      <div class="end-head"><h1>${text.head}</h1><span class="tag ${won ? 'net' : 'alert'}">${won ? 'YOU WIN' : 'YOU LOSE'}</span></div>
      <p class="end-why"><b>${text.why}</b></p>
      <p>${night.text}</p>
      <p class="end-next"><b>Next time:</b> ${won && e.setup.difficulty === 'hard' ? 'That was the hardest opponent there is. Try the other side.' : text.next}</p>
      <div class="menu-foot"><button class="btn primary" id="again">PLAY AGAIN</button><button class="btn" id="menu">MENU</button><button class="btn" id="an">ANALYSIS</button></div>
    </div></div>
    <p class="step-label" style="margin-top:20px">THE WHOLE NIGHT, NOTHING HIDDEN</p>
    <div class="replay">${night.svg}</div>
    <p class="note">The line is the attacker's chance of winning if both sides played perfectly from that point, worked out exactly from the rules.</p>
    </div></div>`;
  root.querySelector('#again')!.addEventListener('click', again);
  root.querySelector('#menu')!.addEventListener('click', toMenu);
  root.querySelector('#an')!.addEventListener('click', onAnalysis);
}

export { TITLE };
