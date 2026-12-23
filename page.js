import { Garden, Patch, Bedtime, level, litMasks, isHappy, sunnyHours, sunAt, seasonOf, NAME, still } from './garden.js?v=27';

const $ = (s, root = document) => root.querySelector(s);
const clock = (h) => { const m = Math.round(h * 60 / 5) * 5, hh = Math.floor(m / 60); return `${(hh + 11) % 12 + 1}:${String(m % 60).padStart(2, '0')} ${hh < 12 ? 'am' : 'pm'}`; };
const mix = (a, b, t) => `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t)).join(' ')})`;
const fill = (range) => range.style.setProperty('--at', `${(range.value - range.min) / (range.max - range.min) * 100}%`);

/* ---------- The garden you can play: the first gardens of Spring ---------- */

const GARDENS = [
  { level: level(4, 4, 0, [['fern', 1, 1, 0, 6]]), pieces: [{ kind: 'tree', c: 3, r: 2 }], answer: [[1, 2]],
    ask: 'This fern gets 7 hours of sun and wants 6\u00a0at\u00a0most. Move the tree to give it more shade.', win: 'Happy fern! That is the whole idea.' },
  { level: level(5, 4, 0, [['fern', 1, 1, 0, 6], ['sunflower', 3, 1, 8, 10]]), pieces: [{ kind: 'trellis', c: 4, r: 3 }], answer: [[1, 2]],
    ask: 'Now two of them. Shade the fern, but leave the sunflower its 8 hours.', win: 'Both happy. One more, with two pieces.' },
  { level: level(5, 5, 0, [['lavender', 1, 1, 6, 7], ['sunflower', 3, 3, 8, 9], ['lavender', 3, 1, 6, 7]]), pieces: [{ kind: 'tree', c: 0, r: 4 }, { kind: 'lantern', c: 4, r: 4 }], answer: [[2, 2], [2, 3]],
    ask: 'Three plants, two pieces. Tall pieces throw long shadows, small ones short.', win: 'All three happy. The game has a new garden like this every day.' },
];

function play() {
  const hero = $('.hero'), box = $('#play'), say = $('#say'), range = $('#hour'), time = $('#clock'), next = $('#next'), run = $('#run'), show = $('#show'), fern = $('.meet'); let shown = false;
  let n = 0, misses = 0, playing = null;
  const garden = new Garden($('canvas', box), GARDENS[0].level, { pieces: GARDENS[0].pieces.map((p) => ({ ...p })), hour: still.matches ? 10 : 7, compass: true });
  garden.fps = 60; garden.invite = true;
  const handles = document.createElement('div'); box.append(handles);

  // Fern at the top of the page is happy while the garden is.
  const mood = (happy) => { const src = `assets/fern-${happy ? 'happy' : 'fussy'}.svg`; if (!fern.src.endsWith(src)) fern.src = src; };
  const setHour = (h) => {
    garden.setHour(h); range.value = h; fill(range); time.textContent = clock(h); range.setAttribute('aria-valuetext', clock(h));
    const low = 1 - Math.min(1, Math.max(0, (sunAt(40, 0, h).elevation - 4) / 34));
    hero.style.setProperty('--sky-a', mix('#FFDD7E', '#FFC46B', low));
  };
  const stop = () => { playing = null; run.textContent = 'Play the day'; };
  const go = (from, to, seconds) => {
    if (still.matches) return setHour(to);
    const me = playing = {}; run.textContent = 'Pause'; const t0 = performance.now();
    const step = () => { if (playing !== me) return; const q = Math.min(1, (performance.now() - t0) / seconds / 1000); setHour(from + (to - from) * q); if (q < 1) requestAnimationFrame(step); else stop(); };
    requestAnimationFrame(step);
  };

  // Tap a piece, then a tile, just like in the app. While a piece is picked up the tiles take the taps.
  // The tap that picks a piece up also ends as a click on the garden behind it; that one is not a tile choice.
  let swallow = false; addEventListener('pointerdown', () => { swallow = false; }, true);
  const pick = (i) => {
    garden.picked = i; garden.invite = false; garden.dirty = true; box.classList.toggle('picking', i !== null);
    if (i !== null) { garden.won = null; say.textContent = `Now tap a tile for the ${NAME[garden.pieces[i].kind]}.`; }
  };
  const speak = () => { const r = report(); say.textContent = r.every((x) => x.ok) ? GARDENS[n].win : misses ? wish(r.find((x) => !x.ok)) : GARDENS[n].ask; };
  const wish = ({ p, h, ok }) => `The ${NAME[p.kind]} gets ${h} hours of sun and ${ok ? 'is happy with that.' : `wants ${h > p.hi ? `${p.hi}\u00a0at\u00a0most` : `at\u00a0least\u00a0${p.lo}`}.`}`;

  const place = () => {
    [...handles.children].forEach((b, i) => {
      const p = garden.pieces[i], L = garden.L; if (!p || !L) return; const m = L.mid(p), tall = p.kind === 'tree' ? 2.2 : p.kind === 'trellis' ? 1.9 : 1.2;
      Object.assign(b.style, { left: `${m.x - L.a * 0.85}px`, top: `${m.y - L.a * tall}px`, width: `${L.a * 1.7}px`, height: `${L.a * (tall + 0.5)}px` });
      b.setAttribute('aria-label', `${NAME[p.kind]}, row ${p.r + 1}, column ${p.c + 1}. Use the arrow keys to move it, or press it to move one tile on.`);
    });
  };
  garden.onLayout = place;

  const report = () => garden.level.plants.map((p, i) => ({ p, h: sunnyHours(p, garden.lit[i]), ok: garden.happy[i] }));
  const settle = () => {
    garden.score(); place();
    if (garden.happy.every(Boolean)) {
      garden.won = performance.now() / 1000; say.textContent = shown ? 'That is one way to do it. Play the day and watch the shadows.' : GARDENS[n].win; mood(true); show.hidden = true; box.classList.add('won');
      next.hidden = false; next.textContent = n < GARDENS.length - 1 ? 'Next garden' : 'Play again';
      return;
    }
    misses++; garden.won = null; shown = false; mood(false); next.hidden = true; box.classList.remove('won');
    say.textContent = `${wish(report().find((r) => !r.ok))}${misses === 1 ? ' At noon, shadows fall to the north.' : ''}`;
    show.hidden = misses < 2;
  };
  const drop = (i, t) => {
    const from = garden.pieces[i], ok = t && garden.free(t, i); garden.drag = null; garden.picked = null; box.classList.remove('picking');
    if (ok && (t.c !== from.c || t.r !== from.r)) { garden.pieces[i] = { kind: from.kind, ...t }; garden.drops.set(i, performance.now() / 1000); garden.invite = false; settle(); } else { garden.score(); place(); }
  };

  const build = () => {
    handles.replaceChildren(...garden.pieces.map((_, i) => {
      const b = document.createElement('button'); b.className = 'grab'; b.type = 'button';
      b.addEventListener('pointerdown', (e) => {
        if (e.button) return; e.preventDefault(); b.setPointerCapture(e.pointerId); stop();
        const r = garden.canvas.getBoundingClientRect(), m = garden.L.mid(garden.pieces[i]), off = { x: e.clientX - r.left - m.x, y: e.clientY - r.top - m.y }, start = { x: e.clientX, y: e.clientY }; let moved = false;
        const move = (ev) => {
          if (!moved && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 4) return; moved = true; garden.invite = false; garden.picked = null; b.classList.add('held');
          const R = garden.canvas.getBoundingClientRect(), x = ev.clientX - R.left - off.x, y = ev.clientY - R.top - off.y, t = garden.L.tile(x, y), over = garden.free(t, i) ? t : null, was = garden.drag?.over;
          garden.drag = { i, x, y, over }; garden.won = null; if (over?.c !== was?.c || over?.r !== was?.r || !was !== !over) garden.score(); garden.dirty = true;
        };
        const end = (ev) => { b.removeEventListener('pointermove', move); b.removeEventListener('pointerup', end); b.removeEventListener('pointercancel', end); b.classList.remove('held'); if (moved) drop(i, ev.type === 'pointerup' ? garden.drag?.over : null); else if (ev.type === 'pointerup') { pick(i); swallow = true; } };
        b.addEventListener('pointermove', move); b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
      });
      b.addEventListener('keydown', (e) => {
        const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (!d) return; e.preventDefault(); stop();
        const p = garden.pieces[i], L = garden.level; let t = { c: p.c + d[0], r: p.r + d[1] };
        while (t.c >= 0 && t.r >= 0 && t.c < L.cols && t.r < L.rows && !garden.free(t, i)) t = { c: t.c + d[0], r: t.r + d[1] };
        if (t.c >= 0 && t.r >= 0 && t.c < L.cols && t.r < L.rows) drop(i, t);
      });
      // Pressed by keyboard, VoiceOver or Switch Control: on to the next free tile.
      b.addEventListener('click', (e) => {
        if (e.detail) return; stop(); const p = garden.pieces[i], L = garden.level, all = L.cols * L.rows;
        for (let k = 1; k < all; k++) { const at = (p.r * L.cols + p.c + k) % all, t = { c: at % L.cols, r: Math.floor(at / L.cols) }; if (garden.free(t, i)) return drop(i, t); }
      });
      return b;
    })); place();
  };
  const open = (k) => {
    n = k; misses = 0; shown = false; mood(false); garden.picked = null; box.classList.remove('picking'); garden.invite = true; const G = GARDENS[n]; garden.load(G.level, G.pieces.map((p) => ({ ...p }))); say.textContent = G.ask; next.hidden = show.hidden = true; box.classList.remove('won'); build();
  };
  garden.canvas.addEventListener('click', (e) => {
    if (swallow) { swallow = false; return; }
    const r = garden.canvas.getBoundingClientRect(), L = garden.L, x = e.clientX - r.left, y = e.clientY - r.top, tile = L.tile(x, y), i = garden.picked;
    if (i !== null && i !== undefined) {
      if (tile && garden.free(tile, i) && (tile.c !== garden.pieces[i].c || tile.r !== garden.pieces[i].r)) return drop(i, tile);
      pick(null); return speak();
    }
    // A tap on a plant: it hops and says what it needs. Plants stand above their tile, so look a little lower too.
    const hit = [0, 0.5, 1, 1.6].map((k) => L.tile(x, y + L.a * k)).map((t) => t && garden.level.plants.findIndex((p) => p.c === t.c && p.r === t.r)).find((k) => k >= 0);
    if (hit !== undefined && hit !== null) { garden.hops.set(hit, performance.now() / 1000); garden.dirty = true; say.textContent = wish(report()[hit]); }
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && box.classList.contains('picking')) { pick(null); speak(); } });
  build(); setHour(garden.hour); say.textContent = GARDENS[0].ask;
  range.addEventListener('input', () => { stop(); setHour(+range.value); });
  run.addEventListener('click', () => { if (playing) return stop(); const from = garden.hour > 17.2 ? 6.5 : garden.hour; go(from, 17.5, (17.5 - from) * 0.73); });
  next.addEventListener('click', (e) => { open((n + 1) % GARDENS.length); if (!e.detail) $('.grab', box)?.focus({ preventScroll: true }); });
  show.addEventListener('click', () => {
    shown = true;
    GARDENS[n].answer.forEach(([c, r], i) => { garden.pieces[i] = { kind: garden.pieces[i].kind, c, r }; garden.drops.set(i, performance.now() / 1000); }); settle();
  });
  // One slow morning once the garden is in view, so the first thing you see is a shadow moving.
  if (!still.matches) { const seen = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; seen.disconnect(); if (!playing && garden.hour === 7) go(7, 12.5, 7); }, { threshold: 0.45 }); seen.observe(garden.canvas); }
}

/* ---------- The same tree in four seasons ---------- */

function seasons() {
  const kinds = { spring: [0, 'fern', 'sunflower'], summer: [23.44, 'fern', 'sunflower'], autumn: [0, 'morningGlory', 'primrose'], winter: [-23.44, 'fern', 'sunflower'] };
  const range = $('#year-hour'), time = $('#year-clock');
  const all = [...document.querySelectorAll('.season canvas')].map((c) => {
    const [decl, a, b] = kinds[c.dataset.season];
    return new Garden(c, level(4, 4, decl, [[a, 1, 2], [b, 2, 1]], [], c.dataset.season), { pieces: [{ kind: 'tree', c: 1, r: 3 }], signs: false, smile: 'lit', hour: 12, room: 4.6 });
  });
  const set = (h) => { all.forEach((g) => g.setHour(h)); range.value = h; fill(range); time.textContent = clock(h); range.setAttribute('aria-valuetext', clock(h)); };
  let held = still.matches, t0 = 0; set(12);
  range.addEventListener('input', () => { held = true; set(+range.value); });
  if (held) return;
  const step = () => { if (held) return; if (all.some((g) => g.visible)) { const now = performance.now(); t0 ||= now; const q = (now - t0) / 14000; if (q >= 1) return set(12); set(7.5 + 9 * (0.5 - 0.5 * Math.cos(q * Math.PI * 2))); } setTimeout(() => requestAnimationFrame(step), 30); };
  step();
}

/* ---------- Today's garden, the real one ---------- */

async function today() {
  const now = new Date(), canvas = $('#today canvas'), range = { held: still.matches };
  const data = await (await fetch('assets/dailies.json?v=1')).json();
  const [y, m, d] = data.start.split('-').map(Number), i = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(y, m - 1, d)) / 864e5);
  const day = data.days[i]; if (!day) return;
  const [cols, rows, decl, plants, scenery, pieces] = day, name = (a) => [data.kinds[a[0]], ...a.slice(1)];
  const garden = new Garden(canvas, level(cols, rows, decl, plants.map(name), scenery.map(name), seasonOf(now.getMonth())), { hour: 12 });
  const date = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }), hours = [...Array(12)].filter((_, k) => sunAt(40, decl, 6.5 + k).lit).length;
  $('#today-date').textContent = `This is the one for ${date.replace(/ (\d+)$/, '\u00a0$1')}.`;
  $('#today-facts').textContent = `${plants.length} plants, ${pieces} ${pieces === 1 ? 'piece' : 'pieces'}, ${hours} sunny hours`;
  canvas.setAttribute('aria-label', `Today's garden: ${plants.map((p) => NAME[data.kinds[p[0]]]).join(', ')}, waiting for shade in the right places`);
  if (range.held) return;
  let t0 = 0; const step = () => { if (garden.visible) { const now = performance.now(); t0 ||= now; const q = (now - t0) / 18000; if (q >= 1) return garden.setHour(12); garden.setHour(8.6 + 6.8 * (0.5 - 0.5 * Math.cos(q * Math.PI * 2))); } setTimeout(() => requestAnimationFrame(step), 30); };
  step();
}

/* ---------- My Garden ---------- */

function patch() {
  const rows = [
    ['cactus:Cactus', 'blossom:Blossom tree', 'pumpkin:Pumpkin', 'poppies:Wild poppies', 'snowdrop:Snowdrops'],
    ['goldenSunflower:Golden sunflower', 'fern:Fern', 'bonsai:Little tree', 'lavender:Lavender', 'rose:Rose'],
    ['snowman:Snowman', 'morningGlory:Morning glory', 'pond:Pond', 'tulip:Tulips', 'sunDaisy:Sun daisy'],
    ['sunflower:Sunflower', 'daisy:Daisies', 'lantern:Stone lantern', 'primrose:Evening primrose', 'mushroom:Mushrooms'],
    ['tulip:Tulips', 'rose:Rose', 'fern:Fern', 'daisy:Daisies', 'lavender:Lavender'],
  ];
  const items = rows.flatMap((row, r) => row.map((s, c) => { const [kind, name] = s.split(':'); return { kind, name, c, r }; })), canvas = $('#patch canvas');
  // Planted from the middle of the island outwards.
  items.sort((a, b) => Math.hypot(a.c - 2, a.r - 2) - Math.hypot(b.c - 2, b.r - 2) || a.c - b.c);
  const p = new Patch(canvas, items, { look: seasonOf(new Date().getMonth()), pots: ['terracotta', 'terracotta', 'blue', 'terracotta', 'cream', 'terracotta', 'terracotta', 'gold'] }); p.fps = 40;
  let last = null;
  const at = (e) => { const r = canvas.getBoundingClientRect(); return p.L && p.hit(e.clientX - r.left, e.clientY - r.top); };
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const it = at(e); canvas.style.cursor = it ? 'pointer' : ''; if (it !== last) { last = it; p.poke(it); } });
  canvas.addEventListener('pointerleave', () => { if (last) { last = null; p.named = null; } });
  canvas.addEventListener('click', (e) => p.poke(at(e)));
}

/* Safari tints its bars with the page's own colour, so that colour follows the sky down the page. */
function sky() {
  const stops = [['.hero', 0, '#FFDD7E'], ['.year', 0, '#FFF1CC'], ['.mine', 0.2, '#FFF1CC'], ['.mine', 0.26, '#FFDD7E'], ['.dusk', 0.15, '#FFDD7E'], ['.dusk', 0.21, '#4A57A0'], ['.help', 0.07, '#4A57A0'], ['.help', 0.11, '#262B5A'], ['.bed', 1, '#262B5A']];
  let due = false;
  const paint = () => {
    due = false; const at = stops.map(([s, f, colour]) => { const r = $(s).getBoundingClientRect(); return [r.top + r.height * f, colour]; }), i = at.findLastIndex(([y]) => y <= 1), [y0, a] = at[Math.max(0, i)], [y1, b] = at[Math.min(at.length - 1, i + 1)];
    document.body.style.backgroundColor = mix(a, b, y1 > y0 ? Math.min(1, Math.max(0, -y0 / (y1 - y0))) : 0);
  };
  addEventListener('scroll', () => { if (!due) { due = true; requestAnimationFrame(paint); } }, { passive: true }); paint();
}

play(); seasons(); patch(); sky(); new Bedtime($('#bed canvas'));
today().catch(() => { $('#today').classList.add('plain'); });
