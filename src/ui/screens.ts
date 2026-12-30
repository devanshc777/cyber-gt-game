import { website as arena } from '../engine/arenas/website';
import type { Role } from '../engine/types';
import { LEVEL_NAME, SUBTITLE } from './copy';
import { art } from './scene';
import type { Level } from './store';

const BOOT = [
  'BIOS 1.0 .......... ok',
  'mounting /arenas .. 1 found',
  'loading website ... ok',
  'opponent cpu ...... armed',
];

/** Battlegrounds still to build: shown locked so the menu reads as a game with more to come. */
const SOON = [
  { name: 'BANK SERVER', icons: ['db', 'fw'] },
  { name: 'HOSPITAL NETWORK', icons: ['staff', 'db'] },
  { name: 'POWER GRID', icons: ['net', 'fw'] },
  { name: 'CLOUD STARTUP', icons: ['web', 'net'] },
];
const LEVELS: Level[] = ['easy', 'normal', 'hard', 'learned'];

const LEVEL_TEXT: Record<Role, Record<Level, string>> = {
  attacker: {
    easy: 'A sleepy guard who picks at random. Room for 14 trace.',
    normal: 'A guard who notices what you repeat. Room for 12 trace.',
    hard: 'A guard with no habits and no mercy. Room for 10 trace.',
    learned: 'A guard that taught itself, one practice night at a time.',
  },
  defender: {
    easy: 'A clumsy thief who picks at random. Start with 4 budget.',
    normal: 'A thief who notices what you repeat. Start with 4 budget.',
    hard: 'A thief with no habits and no mercy. Start with 2 budget.',
    learned: 'A thief that taught itself, one practice night at a time.',
  },
};

export interface MainMenu { play: () => void; how: () => void; games: () => void }

/** The old machine boots, then offers the main menu on the same screen. */
export function title(root: HTMLElement, go: MainMenu, played: number, boot: boolean) {
  root.innerHTML = `<div class="title-screen"><div class="ts-bg" style="background-image:url(${import.meta.env.BASE_URL}art/menu.jpg)"></div>
    <div class="ts-copy"><h1 class="title">ATTACKER<br><em>//</em> DEFENDER</h1><p class="tagline">${SUBTITLE}</p>
    <pre class="boot" id="boot"></pre>
    <nav class="main-menu" id="main" hidden>
      <button data-go="play">PLAY</button>
      <button data-go="how">HOW TO PLAY</button>
      <button data-go="games">MY GAMES${played ? ` <small>${played}</small>` : ''}</button>
    </nav></div></div>`;
  const screen = root.querySelector<HTMLElement>('.title-screen')!;
  const bg = root.querySelector<HTMLElement>('.ts-bg')!;
  const main = root.querySelector<HTMLElement>('#main')!;
  const bootText = root.querySelector<HTMLElement>('#boot')!;
  let line = 0;
  const ready = () => {
    clearInterval(tick);
    bootText.hidden = true;
    if (!main.hidden) return;
    main.hidden = false;
    main.querySelector<HTMLElement>('button')!.focus({ preventScroll: true });
  };
  const tick = setInterval(() => {
    bootText.textContent = BOOT.slice(0, ++line).join('\n');
    if (line > BOOT.length) ready();
  }, 240);
  if (!boot) ready();
  // the scene drifts a little against the pointer, so the old machine feels like it sits in a room
  const drift = (e: PointerEvent) => {
    if (!screen.isConnected) return removeEventListener('pointermove', drift);
    bg.style.transform = `scale(1.06) translate(${(e.clientX / innerWidth - 0.5) * -14}px, ${(e.clientY / innerHeight - 0.5) * -10}px)`;
  };
  addEventListener('pointermove', drift);
  let gone = false;
  const leave = (to: keyof MainMenu) => {
    if (gone) return;
    gone = true;
    screen.classList.add('off');
    setTimeout(go[to], 420);
  };
  const key = (e: KeyboardEvent) => {
    if (!screen.isConnected) return removeEventListener('keydown', key);
    if (main.hidden) { if (!e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); ready(); } return; }
    const items = [...main.querySelectorAll<HTMLElement>('button')], k = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown') items[(k + 1) % items.length]!.focus();
    else if (e.key === 'ArrowUp') items[(k - 1 + items.length) % items.length]!.focus();
  };
  addEventListener('keydown', key);
  screen.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-go]');
    if (b) leave(b.dataset.go as keyof MainMenu);
    else ready();
  });
}

/** Battleground, side and opponent on one screen. Opens on what was played last. */
export function newGame(root: HTMLElement, last: { role: Role; level: Level } | null, onStart: (role: Role, level: Level) => void, onBack: () => void) {
  let role = last?.role ?? null, level = last?.level ?? null;
  const draw = () => {
    root.querySelector('#sides')!.querySelectorAll<HTMLElement>('.card').forEach((c) => c.classList.toggle('on', c.dataset.v === role));
    root.querySelector('#levels')!.innerHTML = LEVELS.map((l) => `<button class="card${level === l ? ' on' : ''}" data-v="${l}"><b>${LEVEL_NAME[l].toUpperCase()}</b><small>${LEVEL_TEXT[role ?? 'attacker'][l]}</small></button>`).join('');
    (root.querySelector('#level-step') as HTMLElement).hidden = !role;
    const start = root.querySelector<HTMLButtonElement>('#start')!;
    start.disabled = !(role && level);
    start.textContent = role && level ? `START AS ${role.toUpperCase()}, ${LEVEL_NAME[level].toUpperCase()}` : 'START';
  };
  root.innerHTML = `
    <div class="setup">
      <button class="link back" id="back">&lsaquo; BACK</button>
      <div class="win"><div class="bar"><span>new_game.exe</span></div><div class="body">
        <p class="step-label">BATTLEGROUND</p>
        <div class="choices" id="arenas">
          <div class="card on" data-v="website"><span class="pics"><img class="wide" src="${art('card-website')}" alt=""></span><span><b>${arena.name.toUpperCase()}</b><small>One night, three doors, nine files.</small></span></div>
          ${SOON.map((s) => `<button class="card soon" disabled><span class="pics">${s.icons.map((i) => `<img src="${art(i)}" alt="">`).join('')}</span><b>${s.name} <span class="tag">COMING SOON</span></b></button>`).join('')}
        </div>
        <p class="step-label" style="margin-top:18px">YOUR SIDE</p>
        <div class="choices two" id="sides">
          <button class="card side" data-v="attacker"><img src="${art('thief-1')}" alt=""><span><b>ATTACKER</b><small>Break in and steal the files. Every move leaves a trace.</small></span></button>
          <button class="card side" data-v="defender"><img src="${art('guard-1')}" alt=""><span><b>DEFENDER</b><small>Keep the vault until dawn. Short on budget, and you cannot see them.</small></span></button>
        </div>
        <div id="level-step"><p class="step-label" style="margin-top:18px">YOUR OPPONENT</p><div class="choices four" id="levels"></div></div>
        <div style="margin-top:18px"><button class="btn primary" id="start" disabled>START</button></div>
      </div></div>
    </div>`;
  draw();
  root.querySelector('.setup')!.addEventListener('click', (e) => {
    const c = (e.target as Element).closest<HTMLElement>('#sides .card, #levels .card');
    if (!c) return;
    if (c.closest('#sides')) role = c.dataset.v as Role;
    else level = c.dataset.v as Level;
    draw();
    root.querySelector(level ? '#start' : '#level-step')!.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  root.querySelector('#start')!.addEventListener('click', () => onStart(role!, level!));
  root.querySelector('#back')!.addEventListener('click', onBack);
}
