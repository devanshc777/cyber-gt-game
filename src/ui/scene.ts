// The place the match happens in: a street, three doors, a server hall and the vault. Rules are drawn literally:
// where you are is where you stand, a lock is a shutter over a door, a stolen file leaves the vault.
// The caller decides what may be shown. This file never sees anything the player's seat may not see.
import type { HuntResult, Phase, Role } from '../engine/types';

const NS = 'http://www.w3.org/2000/svg';

/** Art lives in public/art, one file per name. */
export const art = (id: string) => `${import.meta.env.BASE_URL}art/${id}.png`;

// Measured on public/art/scene.webp, in its own pixels.
const GROUND = 755, STREET = 250, HALL = 1085, RACK = 1010, HATCH = 936, VAULT = 1215, BODY = 158;
const DOORS: Record<string, { x: number; sign: string }> = { A6: { x: 476, sign: 'STAFF' }, A4: { x: 632, sign: 'WEBSITE' }, A3: { x: 788, sign: 'LOGIN' } };
const DOOR_OF_LOCK: Record<string, string> = { D6: 'A6', D2: 'A4', D3: 'A3' };
const FILES = [700, 600, 503].flatMap((y) => [1318, 1383, 1448].map((x) => ({ x, y })));

export interface Look {
  /** Where to draw the attacker. A number is the chance they are inside: drawn as two faint figures. */
  place: Phase | number;
  files: number;
  hiding: boolean;
  backdoor: boolean;
}
export interface Beat {
  /** Null: this seat did not see it. */
  attack: string | null;
  defense: string;
  stopped: boolean;
  hunt: HuntResult | null;
  from: Look;
  to: Look;
}

function el(tag: string, attrs: Record<string, string | number>, text?: string): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text) e.textContent = text;
  return e;
}
const sprite = (id: string, size = BODY, cls = '') => el('image', { href: art(id), width: size, height: size, x: -size / 2, y: -size, class: cls });

export class Scene {
  readonly svg: SVGSVGElement;
  private thief = sprite('thief-0');
  private ghosts = [sprite('thief-0', BODY, 'ghost'), sprite('thief-0', BODY, 'ghost')] as const;
  private ghostTags = [el('text', { class: 'tag-text' }), el('text', { class: 'tag-text' })] as const;
  private you = el('text', { class: 'tag-text you' }, 'YOU');
  private hatch = sprite('fx-backdoor', 74, 'hatch');
  private files = FILES.map((f) => { const s = sprite('file', 78, 'vault-file'); s.setAttribute('transform', `translate(${f.x} ${f.y + 34})`); return s; });
  private fx = el('g', {});
  private fast = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(private host: HTMLElement, private role: Role) {
    this.svg = el('svg', { viewBox: '0 215 1536 585', class: 'scene', role: 'img', 'aria-label': 'A street, a building with three doors, and a server hall with a vault of nine files' }) as SVGSVGElement;
    this.svg.append(el('image', { href: `${import.meta.env.BASE_URL}art/scene.webp`, x: 0, y: 215, width: 1536, height: 585 }));
    // the sky dither fades into the frame instead of stopping at an edge
    const fade = el('linearGradient', { id: 'sky-fade' });
    fade.append(el('stop', { offset: 0, 'stop-color': '#0d0e0d' }), el('stop', { offset: 1, 'stop-color': '#0d0e0d', 'stop-opacity': 0 }));
    this.svg.append(fade, el('rect', { x: -1, y: 215, width: 130, height: 536, fill: 'url(#sky-fade)' }));
    for (const d of Object.values(DOORS)) this.svg.append(el('text', { x: d.x, y: 573, class: 'sign' }, d.sign));
    for (const [x, t] of [[180, 'OUTSIDE'], [632, 'THREE WAYS IN'], [1080, 'INSIDE'], [1383, 'THE VAULT']] as const) this.svg.append(el('text', { x, y: 786, class: 'place' }, t));
    this.hatch.setAttribute('transform', `translate(${HATCH} ${GROUND})`);
    this.svg.append(...this.files, this.hatch, ...this.ghosts, ...this.ghostTags, this.thief, this.you, this.fx);
    host.append(this.svg);
  }

  private at(e: SVGElement, x: number, y = GROUND) {
    e.setAttribute('transform', `translate(${x} ${y})`);
    if (e === this.thief) this.follow(x);
  }
  /** On a phone the scene is wider than the screen: keep the action in the middle. */
  private follow(x: number) {
    const h = this.host;
    if (h.scrollWidth > h.clientWidth) h.scrollLeft = (x / 1536) * h.scrollWidth - h.clientWidth / 2;
  }
  private pose(id: string) { this.thief.setAttribute('href', art(id)); }
  private wait(ms: number) { return new Promise<void>((r) => setTimeout(r, this.fast ? Math.min(ms, 60) : ms)); }
  private spot = (p: Phase) => (p === 'inside' ? HALL : STREET);

  /** Draws a state with no motion. */
  rest(l: Look) {
    const seen = typeof l.place === 'string';
    const place = l.place;
    this.fx.replaceChildren();
    this.thief.style.display = seen ? '' : 'none';
    this.you.style.display = seen ? '' : 'none';
    this.you.textContent = this.role === 'attacker' ? 'YOU' : 'THEM';
    this.ghosts.forEach((g, i) => {
      const p = seen ? 0 : i ? (place as number) : 1 - (place as number);
      const x = i ? HALL : STREET;
      g.style.display = this.ghostTags[i]!.style.display = p < 0.02 ? 'none' : '';
      g.style.opacity = `${0.35 + 0.6 * p}`;
      this.at(g, x);
      this.at(this.ghostTags[i]!, x, GROUND - 142);
      this.ghostTags[i]!.textContent = p > 0.98 ? 'THEY ARE HERE' : `HERE? ${Math.round(p * 100)}%`;
    });
    if (typeof place === 'number') this.follow(place > 0.5 ? HALL : 700);
    if (typeof place === 'string') {
      this.pose(l.hiding ? 'thief-hide' : 'thief-0');
      this.at(this.thief, this.spot(place));
      this.at(this.you, this.spot(place), GROUND - (l.hiding ? 108 : 138));
      this.thief.style.opacity = l.hiding ? '.6' : '1';
    }
    this.hatch.style.display = l.backdoor ? '' : 'none';
    this.files.forEach((f, i) => f.classList.toggle('gone', i >= this.files.length - l.files));
  }

  /** Highlights what a defence card would guard, while it is hovered. */
  guard(d: string | null) {
    this.fx.replaceChildren();
    if (!d) return;
    const door = DOOR_OF_LOCK[d];
    const box = (x: number, y: number, w: number, h: number) => this.fx.append(el('rect', { x, y, width: w, height: h, class: 'guard-box' }));
    if (door) box(DOORS[door]!.x - 58, 594, 116, 162);
    if (d === 'D5') box(352, 340, 530, 416);
    if (d === 'D4') box(1256, 418, 254, 336);
    if (d === 'D7') box(906, 516, 344, 238);
    if (d === 'D1') { box(976, 390, 112, 70); }
  }

  private async slide(e: SVGElement, x0: number, x1: number, ms: number, y0 = GROUND, y1 = GROUND, frames?: string[]) {
    if (this.fast) { this.at(e, x1, y1); return; }
    const t0 = performance.now();
    await new Promise<void>((done) => {
      const id = setInterval(() => {
        const t = Math.min(1, (performance.now() - t0) / ms);
        this.at(e, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
        if (frames) e.setAttribute('href', art(frames[Math.floor((performance.now() - t0) / 110) % frames.length]!));
        if (t >= 1) { clearInterval(id); done(); }
      }, 16);
    });
  }
  private walk = (x0: number, x1: number, ms = Math.abs(x1 - x0) * 1.3) =>
    this.slide(this.thief, x0, x1, ms, GROUND, GROUND, ['thief-1', 'thief-2', 'thief-3', 'thief-2']);

  private async shutter(x: number, y = GROUND + 4, size = 196) {
    const s = sprite('shutter', size, 'drop');
    const g = el('g', {});
    this.at(g, x, y);
    g.append(s);
    this.fx.append(g);
    await this.wait(260);
  }
  private burst(x: number, y: number, size = 110, id = 'fx-hit') {
    const g = el('g', {});
    this.at(g, x, y + size / 2);
    g.append(sprite(id, size, 'burst'));
    this.fx.append(g);
  }
  private shake() {
    this.svg.classList.remove('shake');
    void this.svg.getBoundingClientRect();
    this.svg.classList.add('shake');
  }
  /** Files leave the vault one at a time and fly to the street. */
  private async take(from: number, to: number) {
    for (let i = from; i < to; i++) {
      const k = this.files.length - 1 - i, f = FILES[k]!;
      const s = sprite('file', 78);
      this.files[k]!.classList.add('gone');
      this.fx.append(s);
      void this.slide(s, f.x, STREET, 620, f.y, 560).then(() => s.remove());
      await this.wait(170);
    }
    await this.wait(460);
  }

  async play(b: Beat): Promise<void> {
    this.rest(b.from);
    this.you.style.display = 'none';
    const { attack: a } = b;
    // The defence takes its place first, so what follows has a visible reason.
    if (b.defense === 'D1') this.fx.append(el('path', { d: `M1010,440 L${a && b.from.place === 'outside' ? '160,756 L360,756' : '940,756 L1240,756'} L1055,440 Z`, class: 'beam' }));
    const lockDoor = DOOR_OF_LOCK[b.defense];
    // An idle lock is still shown: seeing the wrong door shut is how you learn why it worked.
    if (lockDoor) await this.shutter(DOORS[lockDoor]!.x);
    if (b.defense === 'D4') await this.shutter(1383, 742, 270);
    if (b.defense === 'D5') { for (const d of Object.values(DOORS)) this.burst(d.x, 670, 90, 'fx-ping'); await this.wait(200); }

    if (b.hunt) await this.playHunt(b);
    else if (a) await this.playAttack(a, b);
    else await this.wait(250);
    if (!a && b.to.files > b.from.files) { this.shake(); await this.take(b.from.files, b.to.files); }
    await this.wait(350); // long enough to see which lock was down
    this.rest(b.to);
  }

  private async playAttack(a: string, b: Beat) {
    const door = DOORS[a];
    if (door) {
      await this.walk(STREET, door.x - (b.stopped ? 74 : 0));
      if (b.stopped) {
        this.burst(door.x - 40, 680, 84, 'fx-blocked');
        this.shake();
        await this.wait(380);
        return this.walk(door.x - 74, STREET, 420);
      }
      this.thief.style.opacity = '0';
      await this.wait(220);
      this.thief.style.opacity = '1';
      this.burst(HATCH, 690, 90);
      await this.walk(HATCH, HALL, 300);
    } else if (a === 'A8') {
      await this.walk(HALL, VAULT, 260);
      this.pose('thief-work');
      await this.wait(260);
      if (b.stopped) { this.burst(1290, 640, 100, 'fx-blocked'); this.shake(); await this.wait(420); }
      else this.shake();
    } else if (a === 'A2') {
      await this.walk(HALL, RACK, 160);
      this.pose('thief-work');
      this.burst(RACK + 90, 660, 90, b.stopped ? 'fx-blocked' : 'fx-ping');
      await this.wait(620);
    } else if (a === 'A9') {
      await this.walk(HALL, HATCH + 70, 220);
      this.pose('thief-work');
      if (b.to.backdoor) this.hatch.style.display = '';
      await this.wait(560);
    } else if (a === 'A1') {
      for (const d of Object.values(DOORS)) { this.burst(d.x, 675, 100, b.stopped ? 'fx-blocked' : 'fx-ping'); await this.wait(190); }
      await this.wait(300);
    } else if (a === 'A5') {
      for (let i = 0; i < 14; i++) {
        const p = sprite('fx-packet', 40);
        const y = 470 + ((i * 83) % 230);
        this.fx.append(p);
        void this.slide(p, STREET + 30, 372, 260, 690, y).then(() => p.remove());
        await this.wait(40);
      }
      this.burst(380, 600, 130, b.stopped ? 'fx-blocked' : 'fx-hit');
      this.shake();
      await this.wait(420);
    } else {
      this.pose('thief-hide');
      this.thief.style.opacity = '.6';
      await this.wait(420);
    }
    if (b.to.files > b.from.files) await this.take(b.from.files, b.to.files);
  }

  private async playHunt(b: Beat) {
    const g = sprite('guard-1');
    this.fx.append(g);
    const hiding = b.attack === 'A7';
    if (b.from.place === 'inside' && hiding) { this.pose('thief-hide'); this.thief.style.opacity = '.6'; }
    if (b.hunt === 'evicted') {
      await this.slide(g, 1240, HALL + 95, 420, GROUND, GROUND, ['guard-0', 'guard-1']);
      this.thief.style.display = '';
      this.ghosts.forEach((x) => (x.style.display = 'none'));
      this.at(this.thief, HALL);
      this.pose('thief-fall');
      this.burst(HALL, 680, 120);
      this.shake();
      this.you.style.display = 'none';
      await this.slide(this.thief, HALL, STREET, 620, GROUND - 60, GROUND);
      return void (await this.wait(160));
    }
    const stop = b.hunt === 'backdoor-burned' ? HATCH + 95 : 960;
    await this.slide(g, 1240, stop, 760, GROUND, GROUND, ['guard-0', 'guard-1']);
    if (b.hunt === 'backdoor-burned') {
      this.hatch.style.display = '';
      this.burst(HATCH, 715, 100);
      this.shake();
      await this.wait(300);
      this.hatch.style.display = 'none';
      g.remove();
      if (b.attack) await this.playAttack(b.attack, b);
    } else {
      g.remove();
      if (b.attack && !hiding) await this.playAttack(b.attack, b);
    }
  }
}
