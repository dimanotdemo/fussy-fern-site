import { Garden, Patch, Bedtime, level, sunAt, seasonOf, NAME, still } from './garden.js?v=28';
import { board, dial, report, wish, clock, fill } from './board.js?v=1';
import { dayOf, count } from './rules.js?v=1';

const $ = (s, root = document) => root.querySelector(s);
const mix = (a, b, t) => `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t)).join(' ')})`;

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
  const hero = $('.hero'), box = $('#play'), say = $('#say'), next = $('#next'), show = $('#show'), fern = $('.meet');
  let n = 0, misses = 0, shown = false;
  const garden = new Garden($('canvas', box), GARDENS[0].level, { hour: still.matches ? 10 : 7, compass: true });
  garden.fps = 60;

  // Fern at the top of the page is happy while the garden is.
  const mood = (happy) => { const src = `assets/fern-${happy ? 'happy' : 'fussy'}.svg`; if (!fern.src.endsWith(src)) fern.src = src; };
  const day = dial(garden, { range: $('#hour'), time: $('#clock'), run: $('#run') }, (h) => {
    const low = 1 - Math.min(1, Math.max(0, (sunAt(40, 0, h).elevation - 4) / 34));
    hero.style.setProperty('--sky-a', mix('#FFDD7E', '#FFC46B', low));
  });
  const speak = () => { const r = report(garden); say.textContent = r.every((x) => x.ok) ? GARDENS[n].win : misses ? wish(r.find((x) => !x.ok)) : GARDENS[n].ask; };
  const settle = () => {
    garden.invite = false;
    if (garden.happy.every(Boolean)) {
      garden.won = performance.now() / 1000; say.textContent = shown ? 'That is one way to do it. Play the day and watch the shadows.' : GARDENS[n].win; mood(true); show.hidden = true; box.classList.add('won');
      next.hidden = false; next.textContent = n < GARDENS.length - 1 ? 'Next garden' : 'Play again';
      return;
    }
    misses++; garden.won = null; shown = false; mood(false); next.hidden = true; box.classList.remove('won');
    say.textContent = `${wish(report(garden).find((r) => !r.ok))}${misses === 1 ? ' At noon, shadows fall to the north.' : ''}`;
    show.hidden = misses < 2;
  };
  const pieces = board(garden, box, {
    touched: day.stop, moved: settle, poked: (k) => { say.textContent = wish(report(garden)[k]); },
    picked: (i) => { if (i === null) speak(); else say.textContent = `Now tap a tile for the ${NAME[garden.pieces[i].kind]}.`; },
  });
  const open = (k) => {
    n = k; misses = 0; shown = false; mood(false); pieces.load(GARDENS[n].level, GARDENS[n].pieces.map((p) => ({ ...p }))); garden.invite = true;
    say.textContent = GARDENS[n].ask; next.hidden = show.hidden = true; box.classList.remove('won');
  };
  open(0); day.set(garden.hour);
  next.addEventListener('click', (e) => { open((n + 1) % GARDENS.length); if (!e.detail) $('.grab', box)?.focus({ preventScroll: true }); });
  show.addEventListener('click', () => { shown = true; pieces.set(GARDENS[n].answer.map(([c, r], i) => ({ kind: garden.pieces[i].kind, c, r }))); settle(); });
  // One slow morning once the garden is in view, so the first thing you see is a shadow moving.
  if (!still.matches) { const seen = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; seen.disconnect(); if (!day.playing && garden.hour === 7) day.go(7, 12.5, 7); }, { threshold: 0.45 }); seen.observe(garden.canvas); }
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
  const day = dayOf(await (await fetch('assets/dailies.json?v=2')).json(), now); if (!day) return;
  const { decl, plants } = day.level, garden = new Garden(canvas, day.level, { hour: 12 });
  const date = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }), hours = [...Array(12)].filter((_, k) => sunAt(40, decl, 6.5 + k).lit).length;
  $('#today-date').textContent = `This is the one for ${date.replace(/ (\d+)$/, '\u00a0$1')}.`;
  $('#today-facts').textContent = `${count(plants.length, 'plant')}, ${count(day.kinds.length, 'piece')}, ${hours} sunny hours`;
  canvas.setAttribute('aria-label', `Today's garden: ${plants.map((p) => NAME[p.kind]).join(', ')}, waiting for shade in the right places`);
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
