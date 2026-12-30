import './style.css';
import { briefing, howToPlay } from './ui/guide';
import { startMatch } from './ui/match';
import { matchReport, myGames } from './ui/report';
import { newGame, title } from './ui/screens';
import { allGames, briefed, replayGame, saveGame, setBriefed, type GameRecord, type Level, type Played } from './ui/store';
import type { Role } from './engine/types';

const root = document.querySelector<HTMLElement>('#app')!;

// Browser history mirrors the screens, so Back always works. A finished match and its briefing replace their own
// entry, so Back never drops you into a match that is over.
type Screen = 'title' | 'setup' | 'brief' | 'match' | 'report' | 'games' | 'how';
let here: Screen = 'title';
let restoring = false, booted = false;
function show(screen: Screen, replace = false) {
  here = screen;
  document.querySelectorAll('.callout, dialog').forEach((n) => n.remove());
  document.body.className = 'dark';
  document.body.style.removeProperty('--heat');
  scrollTo(0, 0);
  if (restoring) return;
  if (replace || history.state === null) history.replaceState({ screen }, '');
  else history.pushState({ screen }, '');
}
addEventListener('popstate', (e) => {
  if (here === 'match' && !confirm('Leave this match? It will not be saved.')) {
    history.pushState({ screen: 'match' }, '');
    return;
  }
  restoring = true;
  const to = (e.state?.screen ?? 'title') as Screen;
  if (to === 'games') toGames();
  else if (to === 'how') toHow();
  else if (to === 'title') toTitle();
  else toSetup();
  restoring = false;
});
const back = () => history.back();

function toTitle() {
  show('title');
  title(root, { play: toSetup, how: toHow, games: toGames }, allGames().length, !booted);
  booted = true;
}
function toSetup() {
  show('setup');
  const last = allGames()[0]?.record ?? null;
  newGame(root, last, (role, level) => (briefed(role) ? play(role, level) : brief(role, () => play(role, level))), back);
}
function brief(role: Role, then: () => void, last?: string) {
  show('brief');
  briefing(root, role, () => { setBriefed(role); then(); }, back, last);
}
function play(role: Role, level: Level) {
  show('match', here === 'brief' || here === 'report');
  startMatch(root, { role, level }, allGames().length, (rounds) => {
    const record: GameRecord = { at: Date.now(), role, level, moves: rounds.map((r) => [r.attack, r.defense]) };
    saveGame(record);
    toReport(replayGame(record)!, true);
  }, back);
}
function toReport(g: Played, fresh: boolean) {
  show('report', fresh);
  if (g.record.role === 'defender') document.body.className = 'light';
  const { role, level } = g.record, other: Role = role === 'attacker' ? 'defender' : 'attacker';
  matchReport(root, g, {
    ...(fresh ? { again: () => play(role, level), swap: () => (briefed(other) ? play(other, level) : brief(other, () => play(other, level))) } : {}),
    menu: toTitle, games: toGames,
  });
}
function toGames() {
  show('games');
  myGames(root, (g) => toReport(g, false), toSetup, back);
}
function toHow() {
  show('how');
  howToPlay(root, (role) => brief(role, back, 'DONE'), toSetup, back);
}

toTitle();
