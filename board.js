// Playing a garden with a mouse, a finger, a keyboard or a screen reader. The practice gardens on the
// home page and today's garden on /play both use this.
import { NAME, sunnyHours, paintPiece, still } from './garden.js?v=28';
import { placed } from './rules.js?v=1';

export const clock = (h) => { const m = Math.round(h * 60 / 5) * 5, hh = Math.floor(m / 60); return `${(hh + 11) % 12 + 1}:${String(m % 60).padStart(2, '0')} ${hh < 12 ? 'am' : 'pm'}`; };
export const fill = (range) => range.style.setProperty('--at', `${(range.value - range.min) / (range.max - range.min) * 100}%`);
export const cap = (s) => s[0].toUpperCase() + s.slice(1);

/** What every plant wants and gets, in the garden's own order. */
export const report = (garden) => garden.level.plants.map((p, i) => ({ p, h: sunnyHours(p, garden.lit[i]), ok: garden.happy[i] }));
export const wish = ({ p, h, ok }) => {
  const part = p.kind === 'morningGlory' ? 'morning sun' : p.kind === 'primrose' ? 'afternoon sun' : 'sun';
  const wants = h > p.hi ? (p.hi ? `${p.hi}\u00a0at\u00a0most` : 'none') : `at\u00a0least\u00a0${p.lo}`;
  return `The ${NAME[p.kind]} gets ${h} ${h === 1 ? 'hour' : 'hours'} of ${part} and ${ok ? 'is happy with that.' : `wants ${wants}.`}`;
};

/** The time slider and its Play the day button. */
export function dial(garden, { range, time, run }, onHour = () => {}) {
  let playing = null;
  const set = (h) => { garden.setHour(h); range.value = h; fill(range); time.textContent = clock(h); range.setAttribute('aria-valuetext', clock(h)); onHour(h); };
  const stop = () => { playing = null; run.textContent = 'Play the day'; };
  const go = (from, to, seconds) => {
    if (still.matches) return set(to);
    const me = playing = {}; run.textContent = 'Pause'; const t0 = performance.now();
    const step = () => { if (playing !== me) return; const q = Math.min(1, (performance.now() - t0) / seconds / 1000); set(from + (to - from) * q); if (q < 1) requestAnimationFrame(step); else stop(); };
    requestAnimationFrame(step);
  };
  range.addEventListener('input', () => { stop(); set(+range.value); });
  run.addEventListener('click', () => { if (playing) return stop(); const from = garden.hour > 17.2 ? 6.5 : garden.hour; go(from, 17.5, (17.5 - from) * 0.73); });
  return { set, stop, go, get playing() { return !!playing; } };
}

/**
 * The pieces. Each one on the garden has an invisible button over it, and with a `tray` each one waiting has a button there.
 * Drag a piece, or press it and then a tile. By keyboard: Enter, arrow keys, Enter.
 *   touched()               a piece was pressed
 *   picked(i)               a piece was picked up (null: put down again)
 *   moved(i, before)        a piece went somewhere else; `before` is every piece as it stood
 *   poked(k)                plant k was tapped
 */
export function board(garden, box, { tray = null, touched = () => {}, picked = () => {}, moved = () => {}, poked = () => {} }) {
  const handles = document.createElement('div'), tiles = document.createElement('div'); box.append(handles, tiles);
  const say = (p) => cap(NAME[p.kind]), where = (t) => `row ${t.r + 1}, column ${t.c + 1}`;
  const button = (i) => (placed(garden.pieces[i]) ? handles : tray ?? handles).querySelector(`[data-piece="${i}"]`);
  let swallow = false, pressed = -1e9, locked = false;
  addEventListener('pointerdown', () => { swallow = false; }, true);

  const place = () => {
    const L = garden.L; if (!L) return;
    for (const b of handles.children) {
      const p = garden.pieces[b.dataset.piece]; if (!p || !placed(p)) continue; const m = L.mid(p), tall = p.kind === 'tree' ? 2.2 : p.kind === 'trellis' ? 1.9 : 1.2;
      Object.assign(b.style, { left: `${m.x - L.a * 0.85}px`, top: `${m.y - L.a * tall}px`, width: `${L.a * 1.7}px`, height: `${L.a * (tall + 0.5)}px` });
    }
    for (const b of tiles.children) { const m = L.mid({ c: +b.dataset.c, r: +b.dataset.r }); Object.assign(b.style, { left: `${m.x - L.a * 0.6}px`, top: `${m.y - L.b * 0.6}px`, width: `${L.a * 1.2}px`, height: `${L.b * 1.2}px` }); }
  };
  garden.onLayout = place;

  const drop = (i, t, byKey = false) => {
    const from = garden.pieces[i], home = t === null && tray, ok = home ? placed(from) : t && garden.free(t, i) && (t.c !== from.c || t.r !== from.r);
    garden.drag = null; garden.picked = null; box.classList.remove('picking');
    if (ok) {
      const before = garden.pieces.map((p) => ({ ...p })); garden.nudge = null;
      garden.pieces[i] = { kind: from.kind, c: t?.c ?? null, r: t?.r ?? null }; if (t) garden.drops.set(i, performance.now() / 1000);
      garden.score(); build(); moved(i, before);
    } else { garden.score(); build(); if (t !== undefined) picked(null); }
    if (byKey && !locked) (button(i) ?? box).focus({ preventScroll: true });
  };

  // Every free tile as a button, for the keyboard and for screen readers. Fingers and mice go to the garden itself.
  const openTiles = (i, byKey) => {
    const { cols, rows } = garden.level, own = garden.pieces[i], list = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (!garden.free({ c, r }, i) || (c === own.c && r === own.r)) continue;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'tile'; b.tabIndex = -1; b.dataset.c = c; b.dataset.r = r; b.setAttribute('aria-label', `Put the ${NAME[own.kind]} on ${where({ c, r })}`);
      b.addEventListener('click', (e) => { e.stopPropagation(); drop(i, { c, r }, true); });
      b.addEventListener('keydown', (e) => {
        const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (!d) return; e.preventDefault();
        // The nearest free tile that way: straight on first, then off to the side.
        const far = (o) => { const x = o.c - c, y = o.r - r, on = x * d[0] + y * d[1]; return on > 0 ? on + Math.abs(x * d[1] + y * d[0]) * 3 : Infinity; };
        const to = list.reduce((a, o) => (far(o) < far(a) ? o : a)); if (far(to) < Infinity) to.b.focus({ preventScroll: true });
      });
      list.push({ c, r, b });
    }
    tiles.replaceChildren(...list.map((o) => o.b)); place(); if (!list.length) return;
    const at = placed(own) ? own : garden.nudge ?? { c: Math.floor(cols / 2), r: Math.floor(rows / 2) }, first = list.reduce((a, o) => (Math.hypot(o.c - at.c, o.r - at.r) < Math.hypot(a.c - at.c, a.r - at.r) ? o : a));
    first.b.tabIndex = 0; if (byKey) first.b.focus({ preventScroll: true });
  };
  const pick = (i, byKey = false) => {
    const was = garden.picked; garden.picked = i; garden.invite = false; garden.dirty = true; box.classList.toggle('picking', i !== null);
    for (const b of tray?.children ?? []) b.setAttribute('aria-pressed', b.dataset.piece === String(i));
    if (i === null) { tiles.replaceChildren(); if (byKey && was !== null) button(was)?.focus({ preventScroll: true }); } else { garden.won = null; openTiles(i, byKey); }
    picked(i);
  };
  // Pressing the piece that is already picked up puts it back: into the tray when there is one.
  const press = (i, byKey) => { if (garden.picked !== i) return pick(i, byKey); if (tray && placed(garden.pieces[i])) return drop(i, null, byKey); pick(null, byKey); };

  // While it is dragged, a piece floats over the whole page, so it shows between the tray and the garden too.
  const ghost = document.createElement('canvas'); ghost.className = 'ghost'; ghost.setAttribute('aria-hidden', 'true');
  const grab = (b, i) => {
    b.addEventListener('pointerdown', (e) => {
      if (e.button || locked) return; e.preventDefault(); b.setPointerCapture(e.pointerId); touched();
      const L = garden.L, r = garden.canvas.getBoundingClientRect(), p = garden.pieces[i], start = { x: e.clientX, y: e.clientY }; let on = false;
      // From the tray the piece stands just above a finger, so the finger does not hide it.
      const m = placed(p) && L.mid(p), off = m ? { x: e.clientX - r.left - m.x, y: e.clientY - r.top - m.y } : { x: 0, y: e.pointerType === 'mouse' ? -L.a * 0.4 : L.a * 0.7 };
      const move = (ev) => {
        if (!on) {
          if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 5) return;
          on = true; if (garden.picked !== null && garden.picked !== undefined) pick(null); garden.invite = false; b.classList.add('held'); paintPiece(ghost, p.kind, L.a, garden.level.look); document.body.append(ghost);
        }
        const R = garden.canvas.getBoundingClientRect(), x = ev.clientX - R.left - off.x, y = ev.clientY - R.top - off.y, t = L.tile(x, y), over = garden.free(t, i) ? t : null, was = garden.drag?.over;
        ghost.style.transform = `translate(${x + R.left}px, ${y + R.top}px)`;
        garden.drag = { i, x, y, over }; garden.won = null; if (over?.c !== was?.c || over?.r !== was?.r || !was !== !over) garden.score(); garden.dirty = true;
      };
      const end = (ev) => {
        b.removeEventListener('pointermove', move); b.removeEventListener('pointerup', end); b.removeEventListener('pointercancel', end); b.classList.remove('held'); ghost.remove();
        if (on) { const d = garden.drag, off_ = d && !garden.L.tile(d.x, d.y); drop(i, ev.type !== 'pointerup' ? undefined : d.over ?? (off_ && tray ? null : undefined)); } else if (ev.type === 'pointerup') { swallow = true; pressed = performance.now(); press(i, false); }
      };
      b.addEventListener('pointermove', move); b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
    });
    // Keyboard, VoiceOver and Switch Control arrive as a click without a pointer before it.
    b.addEventListener('click', () => { if (locked || performance.now() - pressed < 600) return; touched(); press(i, true); });
    b.addEventListener('keydown', (e) => { if (!tray || !placed(garden.pieces[i]) || (e.key !== 'Backspace' && e.key !== 'Delete')) return; e.preventDefault(); touched(); drop(i, null, true); });
  };

  function build() {
    const make = (p, i) => {
      const b = document.createElement('button'), up = placed(p); b.type = 'button'; b.dataset.piece = i; b.className = up ? 'grab' : 'waiting';
      if (up) b.setAttribute('aria-label', `${say(p)}, ${where(p)}. Pick it up to move it.`);
      else { const c = document.createElement('canvas'); paintPiece(c, p.kind, 26, garden.level.look); b.append(c, say(p)); b.setAttribute('aria-pressed', 'false'); }
      grab(b, i); return b;
    };
    const all = garden.pieces.map(make); tiles.replaceChildren();
    handles.replaceChildren(...all.filter((_, i) => placed(garden.pieces[i]))); tray?.replaceChildren(...all.filter((_, i) => !placed(garden.pieces[i]))); place();
  }

  garden.canvas.addEventListener('click', (e) => {
    if (swallow) { swallow = false; return; }
    const r = garden.canvas.getBoundingClientRect(), L = garden.L, x = e.clientX - r.left, y = e.clientY - r.top, tile = L.tile(x, y), i = garden.picked;
    if (i !== null && i !== undefined) {
      const there = tile ? garden.pieces.findIndex((p) => p.c === tile.c && p.r === tile.r) : -1;
      if (there >= 0) return press(there, false);
      if (tile && garden.free(tile, i)) return drop(i, tile);
      return pick(null);
    }
    // A tap on a plant: it hops and says what it needs. Plants stand above their tile, so look a little lower too.
    const hit = [0, 0.5, 1, 1.6].map((k) => L.tile(x, y + L.a * k)).map((t) => t && garden.level.plants.findIndex((p) => p.c === t.c && p.r === t.r)).find((k) => k >= 0);
    if (hit !== undefined && hit !== null) { garden.hops.set(hit, performance.now() / 1000); garden.dirty = true; poked(hit); }
  });
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape' && box.classList.contains('picking')) pick(null, true); });
  tray?.addEventListener('keydown', (e) => { if (e.key === 'Escape' && box.classList.contains('picking')) pick(null, true); });

  return {
    /** Opens a garden: its level and its pieces, each { kind, c, r }, with c null while it waits in the tray. */
    load(level, pieces) { garden.picked = null; garden.nudge = null; box.classList.remove('picking'); garden.load(level, pieces); build(); },
    /** Puts the pieces where they are given (undo, start over, a hint). */
    set(pieces) { garden.pieces.forEach((p, i) => { const q = pieces[i]; if (placed(q) && (q.c !== p.c || q.r !== p.r)) garden.drops.set(i, performance.now() / 1000); }); garden.pieces = pieces.map((p) => ({ ...p })); garden.picked = null; garden.nudge = null; box.classList.remove('picking'); garden.score(); build(); },
    lock(yes) { locked = yes; handles.hidden = yes; },
    unpick() { if (garden.picked !== null && garden.picked !== undefined) pick(null); },
  };
}
