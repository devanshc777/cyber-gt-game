// What a player gets back from their own games: the match report, and My Games.
import { website as arena } from '../engine/arenas/website';
import { solved } from '../engine/solve';
import type { Role } from '../engine/types';
import { costliest, notes, proof, type Note } from './coach';
import { END_TEXT, LEVEL_NAME, clock, nameOf } from './copy';
import { art } from './scene';
import { allGames, clearGames, settingsFor, type Level, type Played } from './store';

const END_PIC = { stolen: 'end-breach', caught: 'end-caught', timeout: 'end-timeout' } as const;
const SIDE: Record<Role, string> = { attacker: 'Attacker', defender: 'Defender' };

/** The night as one picture: both moves each round, and the attacker's chance of winning. */
function timeline(g: Played): { svg: string; text: string } {
  const sol = solved(arena, settingsFor(g.record.role, g.record.level));
  const odds = g.states.map((s) => 100 * Math.max(0, sol.value(s)));
  const n = g.history.length, W = 980, L = 92, step = (W - L - 10) / Math.max(n, 6), H = 250, top = 48, bottom = 170;
  const x = (i: number) => L + i * step, y = (p: number) => bottom - ((bottom - top) * p) / 100;
  let key = 0;
  g.history.forEach((_, i) => { if (Math.abs(odds[i + 1]! - odds[i]!) > Math.abs(odds[key + 1]! - odds[key]!)) key = i; });
  const cols = g.history.map((r, i) => {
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
  const k = g.history[key]!;
  const what = k.hunt === 'evicted' ? `a Threat Hunt caught ${nameOf(k.attack)} inside`
    : k.stopped ? `${nameOf(k.defense)} stopped ${nameOf(k.attack)}`
      : k.stopped === null ? `the attacker lay low while the defender played ${nameOf(k.defense)}` : `${nameOf(k.attack)} went through against ${nameOf(k.defense)}`;
  const text = `<b>The round that decided it: ${clock(k.round)}.</b> ${what[0]!.toUpperCase()}${what.slice(1)}. The attacker's chance went from ${Math.round(odds[key]!)}% to ${Math.round(odds[key + 1]!)}%.`;
  return { svg, text };
}

const noteCard = (n: Note, role: Role, level: Level, withProof: boolean) => `<li class="${n.good ? 'good' : 'fix'}"><b>${n.good ? '&#10003;' : '&rarr;'} ${n.title}</b><span>${n.text}</span>${withProof && !n.good ? `<small>${proof(role, n.habit, level)}</small>` : ''}</li>`;

export interface ReportActions { again?: () => void; swap?: () => void; menu: () => void; games: () => void }

/** One match: the result, what to change next time, then the whole night with nothing hidden. */
export function matchReport(root: HTMLElement, g: Played, act: ReportActions) {
  const { role, level } = g.record;
  const text = END_TEXT[role][g.final.reason!];
  const night = timeline(g);
  const all = notes(g);
  const shown = [...all.filter((n) => n.good).slice(0, 1), ...all.filter((n) => !n.good).slice(0, 2)];
  const costly = costliest(g);
  root.innerHTML = `
    <div class="end-card win"><div class="body">
    <div class="end-split"><img class="end-scene" src="${art(END_PIC[g.final.reason!])}" alt=""><div>
      <div class="end-head"><h1>${text.head}</h1><span class="tag ${g.won ? 'net' : 'alert'}">${g.won ? 'YOU WIN' : 'YOU LOSE'}</span></div>
      <p class="end-why"><b>${text.why}</b> <span class="note">${SIDE[role]}, ${LEVEL_NAME[level]}, ${g.history.length} rounds.</span></p>
      <p>${night.text}</p>
      <div class="menu-foot">${act.again ? '<button class="btn primary" id="again">PLAY AGAIN</button>' : ''}${act.swap ? '<button class="btn" id="swap">SWITCH SIDES</button>' : ''}<button class="btn" id="games">MY GAMES</button><button class="btn" id="menu">MENU</button></div>
    </div></div>
    ${shown.length || costly ? `<p class="step-label" style="margin-top:20px">YOUR NIGHT, REVIEWED</p>
    <ul class="coach">${shown.map((n) => noteCard(n, role, level, true)).join('')}${costly ? `<li class="fix wide"><span>${costly}</span></li>` : ''}</ul>` : ''}
    <p class="step-label" style="margin-top:20px">THE WHOLE NIGHT, NOTHING HIDDEN</p>
    <div class="replay">${night.svg}</div>
    <p class="note">The line is the attacker's chance of winning from that point if both sides played perfectly.</p>
    </div></div>`;
  root.querySelector('#again')?.addEventListener('click', act.again!);
  root.querySelector('#swap')?.addEventListener('click', act.swap!);
  root.querySelector('#menu')!.addEventListener('click', act.menu);
  root.querySelector('#games')!.addEventListener('click', act.games);
}

const LEVELS: Level[] = ['easy', 'normal', 'hard', 'learned'];

/** Every game played in this browser: the record, the habit to work on, and each match to reopen. */
export function myGames(root: HTMLElement, open: (g: Played) => void, play: () => void, back: () => void) {
  const games = allGames();
  const head = `<button class="link back" id="back">&lsaquo; BACK</button>`;
  if (!games.length) {
    root.innerHTML = `<div class="setup">${head}<div class="win"><div class="bar"><span>my_games.log</span></div><div class="body empty">
      <img src="${art('D8')}" alt=""><h2>NO GAMES YET</h2><p>Play a match and it shows up here, with a review of how you played.</p><button class="btn primary" id="play">PLAY</button></div></div></div>`;
    root.querySelector('#play')!.addEventListener('click', play);
    root.querySelector('#back')!.addEventListener('click', back);
    return;
  }
  let streak = 0;
  while (games[streak]?.won) streak++;
  let best = 0, run = 0;
  for (const g of games) best = Math.max(best, (run = g.won ? run + 1 : 0));
  const rate = (list: Played[]) => (list.length ? `${Math.round((100 * list.filter((g) => g.won).length) / list.length)}%` : '');
  const table = (['attacker', 'defender'] as Role[]).map((role) => `<tr><th>${SIDE[role]}</th>${LEVELS.map((l) => {
    const list = games.filter((g) => g.record.role === role && g.record.level === l);
    return `<td>${list.length ? `<b>${rate(list)}</b> <small>${list.length} played</small>` : '<small>not yet</small>'}</td>`;
  }).join('')}</tr>`).join('');

  // the advice that came up in the most of this side's recent games
  const habit = (role: Role) => {
    const mine = games.filter((g) => g.record.role === role).slice(0, 10);
    if (mine.length < 2) return '';
    const seen = new Map<string, { n: number; note: Note; level: Level }>();
    for (const g of mine) for (const note of notes(g).filter((x) => !x.good)) {
      const e = seen.get(note.habit) ?? { n: 0, note, level: g.record.level };
      e.n++;
      seen.set(note.habit, e);
    }
    const top = [...seen.values()].sort((a, b) => b.n - a.n)[0];
    if (!top || top.n < 2) return `<li class="good"><b>&#10003; ${SIDE[role]}: no bad habits showing</b><span>Nothing came up twice in your last ${mine.length} games.</span></li>`;
    return `<li class="fix"><b>&rarr; ${SIDE[role]}: ${top.note.title.toLowerCase()}</b><span>This came up in ${top.n} of your last ${mine.length} games. Latest: ${top.note.text[0]!.toLowerCase()}${top.note.text.slice(1)}</span><small>${proof(role, top.note.habit, top.level)}</small></li>`;
  };
  const habits = habit('attacker') + habit('defender');
  const date = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  root.innerHTML = `<div class="setup">${head}<div class="win"><div class="bar"><span>my_games.log</span></div><div class="body">
    <div class="stats"><div><b>${games.length}</b><small>played</small></div><div><b>${rate(games)}</b><small>won</small></div><div><b>${streak}</b><small>win streak</small></div><div><b>${best}</b><small>best streak</small></div></div>
    <div class="scroll"><table class="record"><thead><tr><th></th>${LEVELS.map((l) => `<th>${LEVEL_NAME[l]}</th>`).join('')}</tr></thead><tbody>${table}</tbody></table></div>
    ${habits ? `<p class="step-label" style="margin-top:18px">WORK ON THIS NEXT</p><ul class="coach">${habits}</ul>` : ''}
    <p class="step-label" style="margin-top:18px">RECENT GAMES</p>
    <div class="games">${games.slice(0, 30).map((g, i) => `<button class="game" data-i="${i}"><span class="tag ${g.won ? 'net' : 'alert'}">${g.won ? 'WON' : 'LOST'}</span><b>${SIDE[g.record.role]}</b><span>${LEVEL_NAME[g.record.level]}</span><span>${g.final.files} of 9 files gone, ${g.final.reason === 'caught' ? 'caught' : g.final.reason === 'stolen' ? 'vault emptied' : 'held to dawn'}</span><small>${date(g.record.at)}</small></button>`).join('')}</div>
    <p class="note" style="margin-top:14px">Saved in this browser only. <button class="link" id="clear">Clear my games</button></p>
  </div></div></div>`;
  root.querySelector('.games')!.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('.game');
    if (b) open(games[+b.dataset.i!]!);
  });
  root.querySelector('#clear')!.addEventListener('click', () => {
    if (!confirm('Delete every saved game in this browser?')) return;
    clearGames();
    myGames(root, open, play, back);
  });
  root.querySelector('#back')!.addEventListener('click', back);
}
