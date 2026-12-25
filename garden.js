// Fussy Fern, drawn for the web. The sun, the shadows, the scoring and the art are ported
// from the app (GardenEngine/Sun.swift, Shadows.swift, BoardView.swift, GardenArt.swift), so a
// garden on this page behaves exactly like the same garden in the game.

const TAU = Math.PI * 2;
const C = {
  ink: '#3B3350', card: '#FFFFFF', good: '#3F9E3A', sun: '#FFC93C', sunDeep: '#FF9F1C',
  grassEdge: '#62B04A', dirtL: '#C9874A', dirtR: '#AE6E37',
  shade: '#6F7EC4', leaf: '#3FA34D', leafLight: '#6CCB5F', leafDark: '#2B7A38', trunk: '#9A6235',
  stone: '#C9C4BC', stoneDark: '#9E978C', wood: '#D39A5C', brick: '#E07A5F', water: '#5EC4E8',
  petal: '#FFC93C', lavender: '#A889E3', petalFaded: '#ECC765', lavenderFaded: '#B9A9D3', gloryFaded: '#9497D8', primroseFaded: '#EFE3AC', leafFaded: '#76B074', warn: '#E5484D', face: '#5C331A', night: '#33408C',
};
/** What the ground and the leaves look like in each season (the same colors as the app's Theme.swift). */
const LOOK = {
  spring: { a: '#8CD86C', b: '#7DCC5F', edge: '#62B04A' },
  summer: { a: '#B4DA5A', b: '#A5CD4E', edge: '#7FAA35' },
  autumn: { a: '#D6D06C', b: '#C9C25D', edge: '#A39A3C', leaves: ['#F6B04E', '#E27F35', '#BC5A2C'] },
  winter: { a: '#EAF4FC', b: '#D7E8F6', edge: '#FFFFFF' },
};
const FALLEN = ['#D9583B', '#EE9235', '#A9713A'], BLOSSOM = '#FFC4DC', SNOWCAP = '#DCEAF8';
/** The season of a month, 0 for January. */
export const seasonOf = (month) => ['winter', 'spring', 'summer', 'autumn'][Math.floor((month + 1) % 12 / 3)];
const HEIGHT = { lantern: 0.4, hedge: 0.7, trellis: 1.1, tree: 1.6, wall: 1.1, oak: 2, pond: 0 };
const NAME = { lantern: 'stone lantern', hedge: 'hedge', trellis: 'trellis', tree: 'tree', fern: 'fern', sunflower: 'sunflower', lavender: 'lavender', morningGlory: 'morning glory', primrose: 'evening primrose' };
const HOURS = Array.from({ length: 12 }, (_, i) => 6.5 + i);
const WINDOW = { morningGlory: 0x3f, primrose: 0xfc0 };
const windowOf = (s) => WINDOW[s] ?? 0xfff;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const bits = (n) => { let k = 0; while (n) { n &= n - 1; k++; } return k; };
const key = (t) => t.c + ',' + t.r;
/** A piece that still waits in the tray has no tile yet. */
const onBoard = (p) => p.c !== null;

/* ---------- The sun and its shadows ---------- */

export function sunAt(latitude, declination, hour) {
  const rad = Math.PI / 180, phi = latitude * rad, d = declination * rad, h = (hour - 12) * 15 * rad;
  const east = -Math.cos(d) * Math.sin(h);
  const north = Math.sin(d) * Math.cos(phi) - Math.cos(d) * Math.sin(phi) * Math.cos(h);
  const up = Math.sin(d) * Math.sin(phi) + Math.cos(d) * Math.cos(phi) * Math.cos(h);
  const elevation = Math.asin(clamp(up, -1, 1)) / rad;
  const flat = Math.hypot(east, north);
  const toward = flat > 1e-9 ? { x: east / flat, y: north / flat } : { x: 0, y: 0 };
  const lit = elevation >= 15;
  const reach = 1 / Math.tan(Math.max(elevation, 9) * rad);
  return { elevation, toward, lit, shadow: { x: -toward.x * reach, y: -toward.y * reach } };
}

function covers(p, o, v) {
  let lo = 0, hi = 1;
  for (const [pc, min, vel] of [[p.x, o.x, v.x], [p.y, o.y, v.y]]) {
    if (Math.abs(vel) < 1e-12) { if (pc < min || pc > min + 1) return false; continue; }
    const a = (pc - min - 1) / vel, b = (pc - min) / vel;
    lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
    if (lo > hi) return false;
  }
  return lo <= hi;
}

function hull(points) {
  const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list) => {
    const out = [];
    for (const q of list) { while (out.length > 1 && cross(out.at(-2), out.at(-1), q) <= 1e-12) out.pop(); out.push(q); }
    return out.slice(0, -1);
  };
  return [...half(p), ...half([...p].reverse())];
}

const origin = (level, t) => ({ x: t.c, y: level.rows - t.r - 1 });
const centre = (level, t) => ({ x: t.c + 0.5, y: level.rows - t.r - 0.5 });
const daylight = (level) => HOURS.reduce((m, h, i) => m | (sunAt(level.lat, level.decl, h).lit ? 1 << i : 0), 0);

/** Which of the day's hours each plant spends in the sun, as bit masks. */
export function litMasks(level, pieces) {
  const suns = HOURS.map((h) => sunAt(level.lat, level.decl, h));
  const casters = [...level.scenery, ...pieces].filter((s) => HEIGHT[s.kind] > 0);
  return level.plants.map((plant) => {
    const p = centre(level, plant);
    return suns.reduce((m, s, i) => {
      if (!s.lit) return m;
      const dark = casters.some((k) => key(k) !== key(plant) && covers(p, origin(level, k), { x: s.shadow.x * HEIGHT[k.kind], y: s.shadow.y * HEIGHT[k.kind] }));
      return dark ? m : m | (1 << i);
    }, 0);
  });
}
export const sunnyHours = (plant, mask) => bits(mask & windowOf(plant.kind));
export const isHappy = (plant, mask) => { const h = sunnyHours(plant, mask); return h >= plant.lo && h <= plant.hi; };

/* ---------- Isometric layout ---------- */

class Layout {
  constructor(w, h, cols, rows, room = 3.6) {
    Object.assign(this, { w, h, cols, rows });
    const span = cols + rows;
    this.a = Math.max(1, Math.min(w / (span + 2.6), h / (span * 0.56 + room)));
    this.b = this.a * 0.56; this.thick = this.a * 0.75; this.lift = this.a * 1.2; this.span = span;
    this.x0 = (w - span * this.a) / 2 + rows * this.a;
    this.y0 = (h - span * this.b - this.thick) / 2 + this.a * 0.6;
    this.sunR = this.a * 0.62;
  }
  iso(u, v) { return { x: this.x0 + (u - v) * this.a, y: this.y0 + (u + v) * this.b }; }
  ground(g) { return this.iso(g.x, this.rows - g.y); }
  mid(t) { return this.iso(t.c + 0.5, t.r + 0.5); }
  tile(x, y) {
    const p = (x - this.x0) / this.a, q = (y - this.y0) / this.b, c = Math.floor((p + q) / 2), r = Math.floor((q - p) / 2);
    return c >= 0 && r >= 0 && c < this.cols && r < this.rows ? { c, r } : null;
  }
  sun(s) {
    let dx = s.toward.x + s.toward.y, dy = (s.toward.x - s.toward.y) * 0.56;
    const len = Math.max(1e-4, Math.hypot(dx, dy)), m = this.sunR * 1.65, o = this.iso(this.cols / 2, this.rows / 2);
    return {
      x: clamp(o.x + dx / len * (this.span * this.a * 0.5 + this.a * 0.9), m, this.w - m),
      y: clamp(o.y + dy / len * (this.span * this.b * 0.5 + this.a * 0.9) - Math.max(0, s.elevation) / 90 * this.a * 2.2, m, this.h - m),
    };
  }
}

/* ---------- Drawing helpers ---------- */

const trace = (g, pts) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); };
const poly = (g, pts, fill) => { trace(g, pts); g.fillStyle = fill; g.fill(); };
const oval = (g, x, y, rx, ry, fill) => { g.beginPath(); g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, TAU); g.fillStyle = fill; g.fill(); };
const dot = (g, x, y, r, fill) => oval(g, x, y, r, r, fill);
const pill = (g, x, y, w, h, r, fill) => { g.beginPath(); g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); g.fillStyle = fill; g.fill(); };
const rope = (g, width, colour, draw) => { g.beginPath(); draw(g); g.lineWidth = width; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = colour; g.stroke(); };
const stem = (g, from, to, bend, width, colour) => rope(g, width, colour, () => { g.moveTo(from.x, from.y); g.quadraticCurveTo((from.x + to.x) / 2 + bend, (from.y + to.y) / 2, to.x, to.y); });
const contact = (g, p, w) => oval(g, p.x, p.y, w / 2, w * 0.22, 'rgba(0,0,0,0.16)');
function ball(g, x, y, r, light, base) {
  const f = g.createRadialGradient(x - r * 0.35, y - r * 0.4, 0, x - r * 0.35, y - r * 0.4, r * 1.6);
  f.addColorStop(0, light); f.addColorStop(1, base); dot(g, x, y, r, f);
}
function head(g, x, y, r, petals, petal, heart) {
  for (let k = 0; k < petals; k++) dot(g, x + r * 0.62 * Math.cos(k / petals * TAU), y + r * 0.62 * Math.sin(k / petals * TAU), r * 0.46, petal);
  dot(g, x, y, r * 0.42, heart);
}
function tinyFace(g, x, y, s, ink) {
  for (const k of [-1, 1]) dot(g, x + k * s * 0.24, y - s * 0.08, s * 0.07, ink);
  rope(g, Math.max(1, s * 0.06), ink, () => g.arc(x, y + s * 0.02, s * 0.2, 0.44, Math.PI - 0.44));
}

/** A small steady stream of numbers from 0 to 1, so scattered things always lie in the same places. */
const steady = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** A pointed leaf, `long` from its middle to each tip. */
function leaf(g, x, y, long, turn, colour, flat = 1) {
  g.save(); g.translate(x, y); g.scale(1, flat); g.rotate(turn); g.beginPath(); g.moveTo(-long, 0);
  g.quadraticCurveTo(0, -long * 0.95, long, 0); g.quadraticCurveTo(0, long * 0.95, -long, 0); g.fillStyle = colour; g.fill(); g.restore();
}

/** Small things lying near the edges of the tiles, clear of whatever stands in the middle. */
function scatter(g, L, look) {
  const a = L.a, next = steady(L.cols * 31 + L.rows * 7 + 5);
  const blades = (p, d, tall, short, colour) => rope(g, Math.max(1, a * 0.045), colour, () => { for (const dx of [-d, 0, d]) { g.moveTo(p.x, p.y); g.lineTo(p.x + dx * a, p.y - a * (dx ? short : tall)); } });
  for (let r = 0; r < L.rows; r++) for (let c = 0; c < L.cols; c++) for (let k = 0; k < (look === 'autumn' ? 3 : 2); k++) {
    const near = 0.1 + next() * 0.12, along = 0.12 + next() * 0.76, far = next() < 0.5 ? near : 1 - near, [u, v] = next() < 0.5 ? [far, along] : [along, far];
    const p = L.iso(c + u, r + v), pick = Math.floor(next() * 10), turn = next() * TAU, size = next();
    if (look === 'spring' && pick < 5) {
      for (let q = 0; q < 5; q++) oval(g, p.x + a * 0.075 * Math.cos(q / 5 * TAU + turn), p.y + a * 0.05 * Math.sin(q / 5 * TAU + turn), a * 0.05, a * 0.038, pick < 3 ? BLOSSOM : '#fff');
      oval(g, p.x, p.y, a * 0.035, a * 0.028, C.petal);
    } else if (look === 'summer' && pick < 6) {
      blades(p, 0.09, 0.2, 0.14, LOOK.summer.edge); if (pick < 2) dot(g, p.x, p.y - a * 0.22, a * 0.065, '#FFF3C4');
    } else if (look === 'autumn' && pick < 8) leaf(g, p.x, p.y, a * (0.16 + 0.06 * size), turn, FALLEN[pick % 3], 0.7);
    else if (look === 'winter' && pick < 3) { oval(g, p.x, p.y, a * 0.2, a * 0.1, '#fff'); blades(p, 0.08, 0.17, 0.12, C.grassEdge); }
  }
}

/** Petals, butterflies, leaves or snowflakes drifting by. Only while things move. */
function weather(g, w, h, a, look, t) {
  if (!t || still.matches) return;
  const next = steady(23);
  for (let k = 0; k < { spring: 5, summer: 2, autumn: 6, winter: 14 }[look]; k++) {
    const x0 = next(), start = next(), pace = 0.8 + 0.4 * next(), phase = next() * TAU, big = 0.75 + 0.5 * next();
    g.save();
    if (look === 'summer') {
      const q = t * 0.25 * pace + phase, open = 0.35 + 0.65 * Math.abs(Math.sin(t * 5 + phase));
      g.translate(w * (0.3 + 0.4 * x0 + 0.2 * Math.sin(q)), h * (0.42 + 0.16 * Math.sin(q * 1.7))); g.rotate(0.35 * Math.cos(q));
      for (const s of [-1, 1]) for (const [y, r] of [[-0.05, 0.13], [0.08, 0.09]]) oval(g, s * a * r * open * 1.05, a * y, a * r * open, a * r, y < 0 ? '#FF8A5C' : '#E8663C');
      pill(g, -a * 0.02, -a * 0.13, a * 0.04, a * 0.26, a * 0.02, C.ink);
    } else {
      const q = (t * pace / (look === 'winter' ? 13 : 17) + start) % 1, sway = Math.sin(t * 0.9 * pace + phase);
      g.globalAlpha = Math.min(1, Math.min(q, 1 - q) * 8) * 0.9; g.translate(x0 * w + sway * a * 0.5, q * h);
      if (look === 'winter') dot(g, 0, 0, a * 0.06 * big, '#fff'); else leaf(g, 0, 0, a * (look === 'autumn' ? 0.17 : 0.1) * big, sway * 0.9 + phase, look === 'spring' ? '#FF9CC2' : FALLEN[Math.floor(phase) % 3]);
    }
    g.restore();
  }
}

function drawIsland(g, L, look = 'spring') {
  const ground = LOOK[look];
  const w = L.iso(0, L.rows), s = L.iso(L.cols, L.rows), e = L.iso(L.cols, 0);
  const down = (p, d) => ({ x: p.x, y: p.y + d });
  g.save();
  g.shadowColor = 'rgba(40,40,90,0.22)'; g.shadowBlur = L.a * 0.8 * (L.dpr || 1); g.shadowOffsetY = L.a * 0.45 * (L.dpr || 1);
  poly(g, [w, s, e, down(e, L.thick), down(s, L.thick), down(w, L.thick)], C.dirtL);
  g.restore();
  poly(g, [w, s, down(s, L.thick), down(w, L.thick)], C.dirtL);
  poly(g, [s, e, down(e, L.thick), down(s, L.thick)], C.dirtR);
  poly(g, [w, s, e, down(e, L.thick * 0.22), down(s, L.thick * 0.22), down(w, L.thick * 0.22)], ground.edge);
  if (look === 'winter') {
    // Snow hanging over the front edges, in uneven soft drips.
    const next = steady(7);
    for (const [from, to, n] of [[w, s, L.cols * 2], [s, e, L.rows * 2]]) for (let k = 0; k < n; k++) {
      const q = (k + 0.5) / n, half = Math.abs(to.x - from.x) / n / 2;
      pill(g, from.x + (to.x - from.x) * q - half, from.y + (to.y - from.y) * q - L.b * 0.1, half * 2, L.thick * (0.3 + 0.3 * next()) + L.b * 0.1, half * 0.95, ground.edge);
    }
    pill(g, s.x - L.a * 0.26, s.y - L.b * 0.3, L.a * 0.52, L.thick * 0.6 + L.b * 0.3, L.a * 0.24, ground.edge);
  }
  for (let r = 0; r < L.rows; r++) for (let c = 0; c < L.cols; c++) {
    poly(g, [L.iso(c, r), L.iso(c + 1, r), L.iso(c + 1, r + 1), L.iso(c, r + 1)], (r + c) % 2 ? ground.b : ground.a);
  }
  scatter(g, L, look);
}

/** The sun: a plain golden disc, palest in the middle, with warm light fading out around it. No face and no rays. */
export function drawSun(g, x, y, r, { dim = false } = {}) {
  g.save(); if (dim) g.globalAlpha *= 0.5;
  const h = g.createRadialGradient(x, y, r * 0.9, x, y, r * 1.9); h.addColorStop(0, 'rgba(255,176,30,0.55)'); h.addColorStop(0.45, 'rgba(255,186,50,0.2)'); h.addColorStop(1, 'rgba(255,196,70,0)');
  dot(g, x, y, r * 1.9, h);
  const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, '#FFE583'); f.addColorStop(0.6, '#FFC936'); f.addColorStop(1, '#FFB01C');
  dot(g, x, y, r, f);
  g.restore();
}

/* ---------- Garden pieces ---------- */

function box(g, p, L, inset, height, top, left, right) {
  const k = 0.5 - inset, up = height * L.lift;
  const at = (du, dv, z) => ({ x: p.x + (du - dv) * L.a, y: p.y + (du + dv) * L.b - z });
  poly(g, [at(-k, k, 0), at(k, k, 0), at(k, k, up), at(-k, k, up)], left);
  poly(g, [at(k, k, 0), at(k, -k, 0), at(k, -k, up), at(k, k, up)], right);
  poly(g, [at(-k, -k, up), at(k, -k, up), at(k, k, up), at(-k, k, up)], top);
}

/** A ball of leaves, with snow on top in winter. */
function crown(g, x, y, r, light, base, look) {
  ball(g, x, y, r, light, base); if (look !== 'winter') return;
  g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); oval(g, x, y - r, r * 1.05, r * 0.75, SNOWCAP); g.restore();
}

function drawPiece(g, kind, base, L, air = 0, time = 0, look = 'spring') {
  const a = L.a, p = { x: base.x, y: base.y - air }, [light, leafy, dark] = LOOK[look].leaves ?? [C.leafLight, C.leaf, C.leafDark];
  if (kind === 'lantern') {
    contact(g, base, a);
    box(g, p, L, 0.26, 0.12, C.stone, C.stoneDark, '#8B857B');
    const m = { x: p.x, y: p.y - L.lift * 0.12 };
    box(g, m, L, 0.32, 0.22, C.stone, C.stone, C.stoneDark);
    pill(g, m.x - a * 0.13, m.y - L.lift * 0.2, a * 0.26, a * 0.2, 2, C.sun);
    poly(g, [{ x: p.x, y: p.y - L.lift * 0.62 }, { x: p.x + a * 0.42, y: p.y - L.lift * 0.32 }, { x: p.x, y: p.y - L.lift * 0.24 }, { x: p.x - a * 0.42, y: p.y - L.lift * 0.32 }], look === 'winter' ? SNOWCAP : C.stoneDark);
  } else if (kind === 'hedge') {
    contact(g, base, a * 1.7);
    for (const [u, v] of [[-0.28, 0], [0, 0], [0.28, 0], [-0.14, 0.12], [0.14, 0.12]]) crown(g, p.x + (u - v) * a, p.y + (u + v) * L.b - L.lift * 0.35, a * 0.42, C.leafLight, C.leaf, look);
  } else if (kind === 'trellis') {
    contact(g, base, a * 1.4);
    const h = L.lift * 1.1, l = { x: p.x - a * 0.55, y: p.y + L.b * 0.1 }, r = { x: p.x + a * 0.55, y: p.y - L.b * 0.1 };
    rope(g, Math.max(2, a * 0.12), C.wood, () => { g.moveTo(l.x, l.y); g.lineTo(l.x, l.y - h); g.quadraticCurveTo(p.x, p.y - h * 1.45, r.x, r.y - h); g.lineTo(r.x, r.y); });
    for (const f of [0.25, 0.5, 0.75]) rope(g, Math.max(1.2, a * 0.06), C.wood, () => { const x = l.x + (r.x - l.x) * f, y = l.y + (r.y - l.y) * f; g.moveTo(x, y); g.lineTo(x, y - h * 1.1); });
    for (const [fx, fy] of [[0.15, 0.55], [0.45, 0.9], [0.75, 0.4], [0.3, 0.25], [0.62, 0.7]]) crown(g, l.x + (r.x - l.x) * fx, l.y - h * fy, a * 0.13, light, leafy, look);
  } else if (kind === 'tree' || kind === 'oak') {
    const big = kind === 'oak';
    contact(g, base, a * (big ? 1.9 : 1.4));
    const th = L.lift * (big ? 1 : 0.7), tw = a * (big ? 0.32 : 0.24);
    pill(g, p.x - tw / 2, p.y - th, tw, th, a * 0.08, C.trunk);
    const x = p.x, y = p.y - L.lift * (big ? 1.6 : 1.15);
    if (big) {
      for (const [dx, dy, r] of [[-0.45, 0.25, 0.55], [0.45, 0.2, 0.52], [-0.2, -0.3, 0.55], [0.25, -0.28, 0.5]]) crown(g, x + dx * a, y + dy * a, a * r, leafy, dark, look);
      crown(g, x, y, a * 0.7, light, leafy, look);
    } else {
      crown(g, x - a * 0.3, y + a * 0.15, a * 0.45, light, leafy, look);
      crown(g, x + a * 0.3, y + a * 0.12, a * 0.42, light, leafy, look);
      crown(g, x, y, a * 0.58, light, leafy, look);
      if (look !== 'winter') oval(g, x - a * 0.14, y - a * 0.3, a * 0.12, a * 0.08, 'rgba(255,255,255,0.35)');
    }
    if (look === 'spring') { const r = a * (big ? 0.85 : 0.7); for (const [dx, dy] of [[-0.75, 0.25], [-0.35, -0.45], [0.1, 0.35], [0.35, -0.2], [0.8, 0.3], [-0.2, 0], [0.15, -0.7]]) dot(g, x + dx * r, y + dy * r, r * 0.13, BLOSSOM); }
  } else if (kind === 'wall') {
    contact(g, base, a * 1.8);
    box(g, p, L, 0.06, 1.1, '#E9A18F', C.brick, '#BE6851');
  } else if (kind === 'pond') {
    const rx = a * 0.85, ry = L.b * 0.85;
    if (look === 'winter') {
      oval(g, p.x, p.y, rx, ry, '#BFE3F5'); g.lineWidth = Math.max(2, a * 0.1); g.strokeStyle = '#fff'; g.stroke();
      return rope(g, Math.max(1, a * 0.05), 'rgba(255,255,255,0.9)', () => { for (const [x, y, long] of [[-0.45, -0.15, 0.5], [0.05, 0.25, 0.42], [0.1, -0.35, 0.3]]) { g.moveTo(p.x + x * rx, p.y + y * ry); g.lineTo(p.x + (x + long) * rx, p.y + (y - 0.22) * ry); } });
    }
    oval(g, p.x, p.y, rx, ry, C.water); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.6)'; g.stroke();
    oval(g, p.x - rx * 0.25 + Math.sin(time * 1.3) * rx * 0.1, p.y - ry * 0.34, rx * 0.25, ry * 0.11, 'rgba(255,255,255,0.55)');
    oval(g, p.x + rx * 0.36, p.y + ry * 0.23 + Math.sin(time * 0.9 + 1) * ry * 0.06, rx * 0.21, ry * 0.18, C.leafLight);
  }
}

/** One piece on a small canvas of its own: in the tray, and under the finger while it is dragged. The middle of its tile is at (1.2a, 2.2a). */
export function paintPiece(canvas, kind, a, look = 'spring') {
  const dpr = Math.min(devicePixelRatio || 1, 3), w = a * 2.4, h = a * 2.8, g = canvas.getContext('2d');
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); canvas.style.width = `${w}px`; canvas.style.height = `${h}px`; canvas.style.setProperty('--a', `${a}px`);
  g.setTransform(dpr, 0, 0, dpr, 0, 0); drawPiece(g, kind, { x: a * 1.2, y: a * 2.2 }, { a, b: a * 0.56, lift: a * 1.2 }, 0, 0, look);
}

/* ---------- Plants ---------- */

const POT = { terracotta: ['#EB8557', '#C76642', '#F59966', '#4D291A'], blue: ['#73ADEB', '#5285CC', '#94C7F7', '#1A2E59'], cream: ['#FAF2E0', '#DBD1BD', '#FFFAED', '#594740'], gold: ['#FFD14D', '#E69E1F', '#FFE680', '#663D0D'] };

function drawPot(g, p, a, happy, style = 'terracotta', asleep = false) {
  const [l, r, rim, ink] = POT[style], w = a * 0.78, h = a * 0.62, top = p.y - h;
  const f = g.createLinearGradient(p.x - w / 2, 0, p.x + w / 2, 0); f.addColorStop(0, l); f.addColorStop(1, r);
  g.beginPath(); g.moveTo(p.x - w / 2, top); g.lineTo(p.x + w / 2, top); g.lineTo(p.x + w * 0.36, top + h);
  g.quadraticCurveTo(p.x, top + h * 1.12, p.x - w * 0.36, top + h); g.closePath(); g.fillStyle = f; g.fill();
  pill(g, p.x - w * 0.56, top - h * 0.18, w * 1.12, h * 0.28, h * 0.12, rim);
  const y = top + h * 0.45, line = Math.max(1, a * 0.05), rad = Math.PI / 180;
  if (asleep || happy) {
    for (const k of [-1, 1]) rope(g, line, ink, () => (asleep ? g.arc(p.x + k * w * 0.2, y - a * 0.04, a * 0.08, 20 * rad, 160 * rad) : g.arc(p.x + k * w * 0.2, y + a * 0.02, a * 0.08, 200 * rad, 340 * rad)));
    if (asleep) rope(g, line, ink, () => g.arc(p.x, y + h * 0.16, w * 0.06, 20 * rad, 160 * rad));
    else { g.beginPath(); g.arc(p.x, y + h * 0.14, w * 0.12, 0, Math.PI); g.closePath(); g.fillStyle = ink; g.fill(); }
    return;
  }
  // Not convinced: a look to one side, one brow down and one up.
  const eye = a * 0.1;
  for (const k of [-1, 1]) { const x = p.x + k * w * 0.2; oval(g, x, y, eye, eye * 0.9, '#FFF5EB'); oval(g, x + eye * 0.4, y + eye * 0.1, eye * 0.5, eye * 0.55, ink); }
  rope(g, line, ink, () => { g.moveTo(p.x - w * 0.34, y - a * 0.12); g.lineTo(p.x - w * 0.07, y - a * 0.06); });
  rope(g, line, ink, () => { g.moveTo(p.x + w * 0.08, y - a * 0.12); g.quadraticCurveTo(p.x + w * 0.21, y - a * 0.21, p.x + w * 0.34, y - a * 0.12); });
  rope(g, line, ink, () => { g.moveTo(p.x - w * 0.11, y + h * 0.36); g.quadraticCurveTo(p.x, y + h * 0.22, p.x + w * 0.12, y + h * 0.33); });
}

function drawPlant(g, kind, base, a, { happy = true, sway = 0, hop = 0, pot = 'terracotta', asleep = false } = {}) {
  contact(g, base, a * 1.1 * Math.max(0.6, 1 - hop / a * 0.6));
  const p = { x: base.x, y: base.y - hop }, top = p.y - a * 0.62, br = sway * a * 0.07, droop = happy ? 0 : a * 0.12;
  const root = { x: p.x, y: top }, thin = Math.max(1.3, a * 0.075);
  switch (kind) {
    case 'sunflower': case 'goldenSunflower': {
      const gold = kind === 'goldenSunflower', x = p.x + (happy ? 0 : a * 0.12) + br, y = top - a * (gold ? 1.05 : 1) + droop;
      if (gold) dot(g, x, y, a * 0.62, 'rgba(255,201,60,0.28)');
      stem(g, root, { x, y }, -a * 0.1, Math.max(1.5, a * 0.09), C.leaf);
      for (const k of [-1, 1]) oval(g, p.x + k * a * 0.18, top - a * 0.37, a * 0.16, a * 0.08, C.leafLight);
      if (gold) { head(g, x, y, a * 0.4, 14, '#FFDB40', '#B8731A'); break; }
      for (let k = 0; k < 12; k++) dot(g, x + a * 0.3 * Math.cos(k / 12 * TAU), y + a * 0.3 * Math.sin(k / 12 * TAU), a * 0.14, happy ? C.petal : C.petalFaded);
      dot(g, x, y, a * 0.2, '#8C5429'); break;
    }
    case 'lavender':
      for (const [dx, h] of [[-0.22, 0.85], [-0.07, 1.05], [0.08, 0.95], [0.22, 0.8]]) {
        const x = p.x + dx * a * (happy ? 1 : 1.5) + br * h, y = top - a * h + droop;
        stem(g, { x: p.x + dx * a * 0.4, y: top }, { x, y }, 0, Math.max(1.2, a * 0.06), C.leaf);
        pill(g, x - a * 0.09, y - a * 0.05, a * 0.18, a * 0.42, a * 0.09, happy ? C.lavender : C.lavenderFaded);
      } break;
    case 'fern':
      for (let k = 0; k < 5; k++) {
        const ang = -Math.PI / 2 + (k - 2) * (happy ? 0.45 : 0.62), len = a * (happy ? 0.95 : 0.8);
        const x = p.x + len * Math.cos(ang) + br, y = top + len * Math.sin(ang) + droop * 1.5;
        const mx = (p.x + x) / 2, my = Math.min(top, y) - a * 0.1, green = k % 2 ? C.leafLight : C.leaf;
        for (let n = 1; n <= 6; n++) {
          const t = n / 6.4, u = 1 - t, qx = u * u * p.x + 2 * u * t * mx + t * t * x, qy = u * u * top + 2 * u * t * my + t * t * y;
          const way = Math.atan2(2 * u * (my - top) + 2 * t * (y - my), 2 * u * (mx - p.x) + 2 * t * (x - mx)), long = a * 0.24 * (1.15 - t * 0.7);
          for (const side of [-1.05, 1.05]) { g.beginPath(); g.ellipse(qx + Math.cos(way + side) * long / 2, qy + Math.sin(way + side) * long / 2, long / 2, long * 0.22, way + side, 0, TAU); g.fillStyle = green; g.fill(); }
        }
        rope(g, Math.max(1, a * 0.045), C.leafDark, () => { g.moveTo(p.x, top); g.quadraticCurveTo(mx, my, x, y); });
      } break;
    case 'morningGlory': {
      const tx = p.x + br, ty = top - a * 1.25;
      rope(g, Math.max(1.5, a * 0.07), C.wood, () => { g.moveTo(p.x, top); g.lineTo(tx, ty); });
      rope(g, Math.max(1.5, a * 0.08), C.leaf, () => { g.moveTo(p.x - a * 0.12, top); g.bezierCurveTo(p.x + a * 0.4, top - a * 0.4, p.x - a * 0.4, top - a * 0.85, tx, ty + a * 0.1); });
      for (const [dx, h] of [[0.22, 0.38], [-0.24, 0.72], [0.14, 1.08]]) {
        const x = p.x + dx * a + br * h, y = top - a * h + droop, r = a * (happy ? 0.2 : 0.13);
        dot(g, x, y, r, happy ? '#6B73F2' : C.gloryFaded); dot(g, x, y, r * 0.5, 'rgba(255,255,255,0.9)'); dot(g, x, y, r * 0.2, C.sun);
      } break;
    }
    case 'primrose':
      for (const k of [-1, 0, 1]) oval(g, p.x + k * a * 0.3, top - a * 0.17 + droop, a * 0.22, a * 0.13, happy ? C.leaf : C.leafFaded);
      for (const [dx, h] of [[-0.26, 0.55], [0.02, 0.8], [0.28, 0.5]]) {
        const x = p.x + dx * a + br * h, y = top - a * h + droop * 1.5, r = a * (happy ? 0.1 : 0.075);
        stem(g, { x: p.x + dx * a * 0.4, y: top }, { x, y }, 0, Math.max(1.2, a * 0.06), C.leaf);
        for (let k = 0; k < 4; k++) dot(g, x + r * 0.9 * Math.cos(k / 4 * TAU + 0.785), y + r * 0.9 * Math.sin(k / 4 * TAU + 0.785), r, happy ? '#FFED8C' : C.primroseFaded);
        dot(g, x, y, r * 0.55, C.sunDeep);
      } break;
    case 'daisy':
      for (const [dx, h, r] of [[-0.24, 0.72, 0.26], [0.2, 0.98, 0.3], [0.02, 0.5, 0.2]]) {
        const q = { x: p.x + dx * a + br * h, y: top - a * h };
        stem(g, root, q, dx * a * 0.3, thin, C.leaf); head(g, q.x, q.y, a * r, 9, '#fff', C.sun);
      } break;
    case 'tulip':
      [[-0.26, 0.8, '#F25966'], [0, 1.05, '#FF9EBF'], [0.26, 0.85, C.sun]].forEach(([dx, h, colour]) => {
        const x = p.x + dx * a + br * h, y = top - a * h, w = a * 0.3, t = a * 0.34;
        stem(g, { x: p.x + dx * a * 0.4, y: top }, { x, y }, 0, thin, C.leaf);
        g.beginPath(); g.moveTo(x - w / 2, y - t * 0.55); g.lineTo(x - w * 0.22, y - t * 0.2); g.lineTo(x, y - t * 0.7); g.lineTo(x + w * 0.22, y - t * 0.2); g.lineTo(x + w / 2, y - t * 0.55);
        g.quadraticCurveTo(x + w * 0.55, y + t * 0.4, x, y + t * 0.45); g.quadraticCurveTo(x - w * 0.55, y + t * 0.4, x - w / 2, y - t * 0.55); g.fillStyle = colour; g.fill();
      }); break;
    case 'mushroom':
      for (const [dx, s] of [[0.2, 0.6], [-0.08, 1]]) {
        const x = p.x + dx * a, h = a * 0.5 * s, w = a * 0.24 * s, cw = a * 0.78 * s, ch = a * 0.44 * s;
        pill(g, x - w / 2, top - h, w, h + a * 0.05, w * 0.4, '#FAF0D9');
        g.beginPath(); g.moveTo(x - cw / 2, top - h); g.quadraticCurveTo(x, top - h - ch * 2, x + cw / 2, top - h); g.closePath(); g.fillStyle = '#EB4D4D'; g.fill();
        for (const [ox, oy, r] of [[-0.2, 0.35, 0.07], [0.12, 0.55, 0.09], [0.26, 0.25, 0.05]]) dot(g, x + ox * cw, top - h - oy * ch, r * cw, '#fff');
      } break;
    case 'rose': {
      const x = p.x + br, y = top - a * 0.95;
      stem(g, root, { x, y }, -a * 0.08, thin, C.leafDark);
      for (const k of [-1, 1]) oval(g, p.x + k * a * 0.2, top - a * 0.4, a * 0.15, a * 0.075, C.leaf);
      dot(g, x, y, a * 0.3, '#E63861'); dot(g, x + a * 0.03, y - a * 0.02, a * 0.2, '#C7244D');
      rope(g, Math.max(1, a * 0.05), '#FF99B3', () => g.arc(x, y, a * 0.12, 3.5, 0.7)); break;
    }
    case 'bonsai': {
      const x = p.x - a * 0.12 + br, y = top - a * 0.7;
      stem(g, root, { x, y }, a * 0.22, Math.max(3, a * 0.16), C.trunk);
      ball(g, x + a * 0.3, y + a * 0.1, a * 0.3, C.leafLight, C.leaf); ball(g, x - a * 0.08, y - a * 0.12, a * 0.42, C.leafLight, C.leaf); break;
    }
    case 'cactus': {
      const w = a * 0.36, h = a * 0.95;
      for (const k of [-1, 1]) { const y = top - h * (k < 0 ? 0.45 : 0.3); rope(g, a * 0.18, '#4DAD6B', () => { g.moveTo(p.x, y); g.lineTo(p.x + k * a * 0.36, y); g.lineTo(p.x + k * a * 0.36, y - a * 0.28); }); }
      pill(g, p.x - w / 2, top - h, w, h + a * 0.05, w / 2, '#4DAD6B');
      rope(g, Math.max(1, a * 0.04), '#338552', () => { g.moveTo(p.x, top - h * 0.9); g.lineTo(p.x, top - a * 0.05); });
      head(g, p.x, top - h - a * 0.02, a * 0.14, 6, '#FF8CB3', C.sun); break;
    }
    case 'snowdrop':
      for (const [dx, h] of [[-0.28, 0.75], [0, 1], [0.28, 0.8]]) {
        const x = p.x + dx * a * 0.6 + br * h, y = top - a * h, bx = x + (dx >= 0 ? 1 : -1) * a * 0.16, by = y + a * 0.14;
        rope(g, thin, C.leaf, () => { g.moveTo(p.x + dx * a * 0.3, top); g.quadraticCurveTo(p.x + dx * a * 0.4, top - a * h * 0.6, x, y); g.quadraticCurveTo(bx, y - a * 0.06, bx, by); });
        oval(g, bx, by + a * 0.14, a * 0.1, a * 0.14, '#fff'); dot(g, bx, by + a * 0.02, a * 0.045, C.leafLight);
      } break;
    case 'poppies':
      [[-0.34, 0.7, '#FF6B40'], [-0.1, 1.05, '#FF8CBF'], [0.14, 0.82, C.lavender], [0.36, 0.6, '#FF6B40']].forEach(([dx, h, colour]) => {
        const q = { x: p.x + dx * a + br * h * 1.4, y: top - a * h };
        stem(g, { x: p.x + dx * a * 0.3, y: top }, q, dx * a * 0.2, Math.max(1, a * 0.05), C.leaf); head(g, q.x, q.y, a * 0.2, 5, colour, '#402E33');
      }); break;
    case 'blossom': {
      const x = p.x + a * 0.1 + br, y = top - a * 0.7;
      stem(g, root, { x, y }, -a * 0.2, Math.max(3, a * 0.15), C.trunk);
      ball(g, x - a * 0.3, y + a * 0.05, a * 0.3, '#FFB8D1', '#F58CB3'); ball(g, x + a * 0.26, y, a * 0.28, '#FFB8D1', '#F58CB3'); ball(g, x, y - a * 0.22, a * 0.38, '#FFB8D1', '#F58CB3');
      for (const [ox, oy] of [[-0.2, -0.3], [0.18, -0.1], [-0.05, 0.02], [0.3, -0.32]]) dot(g, x + ox * a, y + oy * a, a * 0.04, '#fff'); break;
    }
    case 'sunDaisy': {
      const x = p.x + br, y = top - a * 0.95;
      stem(g, root, { x, y }, a * 0.06, thin, C.leaf); head(g, x, y, a * 0.42, 12, '#FF9E33', '#FFE04D'); tinyFace(g, x, y, a * 0.3, '#73400D'); break;
    }
  }
  drawPot(g, p, a, happy, pot, asleep);
}

/** Anything that can stand in My Garden. */
/** The garden's plants after each move, a row per move: '1' is happy, '0' is not. */
export function paintMoods(canvas, plants, rows, a = rows.length > 4 ? 17 : 22) {
  const dpr = Math.min(devicePixelRatio || 1, 3), col = a * 2.3, line = a * 2.75, w = col * plants.length, h = line * rows.length + a * 0.3, g = canvas.getContext('2d');
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); canvas.style.width = `${w}px`; canvas.style.height = `${h}px`; g.setTransform(dpr, 0, 0, dpr, 0, 0);
  rows.forEach((row, r) => plants.forEach((p, i) => drawPlant(g, p.kind, { x: col * (i + 0.5), y: line * r + a * 2.4 }, a, { happy: row[i] === '1' })));
}

function drawItem(g, kind, base, L, a, opts) {
  const hop = opts.hop || 0;
  if (kind === 'pond') return drawPiece(g, 'pond', base, L, 0, opts.time, opts.look);
  if (kind === 'lantern') return drawPiece(g, 'lantern', base, L, hop, 0, opts.look);
  if (kind === 'pumpkin') {
    contact(g, base, a * 1.2); const y = base.y - a * 0.32 - hop;
    for (const [dx, w] of [[-0.3, 0.5], [0.3, 0.5], [0, 0.62]]) oval(g, base.x + dx * a, y, a * w / 2, a * 0.34, dx ? '#ED7A24' : '#FF9933');
    stem(g, { x: base.x, y: y - a * 0.32 }, { x: base.x + a * 0.08, y: y - a * 0.5 }, 0, Math.max(2, a * 0.1), C.leafDark);
    return tinyFace(g, base.x, y + a * 0.02, a * 0.5, '#662E0D');
  }
  if (kind === 'snowman') {
    contact(g, base, a * 1.1); const y = base.y - hop, h = y - a * 0.95;
    ball(g, base.x, y - a * 0.36, a * 0.4, '#F7FAFF', '#D6E3F7'); ball(g, base.x, h, a * 0.28, '#F7FAFF', '#D6E3F7'); tinyFace(g, base.x, h - a * 0.02, a * 0.36, '#333347');
    poly(g, [{ x: base.x, y: h - a * 0.02 }, { x: base.x + a * 0.22, y: h + a * 0.04 }, { x: base.x, y: h + a * 0.07 }], C.sunDeep);
    return pill(g, base.x - a * 0.3, y - a * 0.76, a * 0.6, a * 0.1, a * 0.05, '#E64D4D');
  }
  drawPlant(g, kind, base, a, opts);
}

/* ---------- A garden on a canvas ---------- */

const PLANT_TOP = { sunflower: 2.25, morningGlory: 2.15, lavender: 1.95, fern: 1.75, primrose: 1.75 };
const running = new Set();
let ticking = false;
function tick(ms) {
  const t = ms / 1000;
  for (const s of running) if (s.visible) s.frame(t);
  if (running.size) requestAnimationFrame(tick); else ticking = false;
}

/** A canvas that keeps its size and pixel density right and only paints while it is on screen. */
class Stage {
  constructor(canvas) {
    this.canvas = canvas; this.g = canvas.getContext('2d'); this.visible = false; this.last = 0; this.dirty = true; this.fps = 30;
    new ResizeObserver(() => this.resize()).observe(canvas);
    new IntersectionObserver(([e]) => {
      this.visible = e.isIntersecting;
      if (this.visible) { this.seen?.(e); this.dirty = true; running.add(this); if (!ticking) { ticking = true; requestAnimationFrame(tick); } } else running.delete(this);
    }, { rootMargin: '80px' }).observe(canvas);
    // First paint straight away, without waiting for the observers to report in.
    queueMicrotask(() => { if (!this.w) this.resize(); this.frame(performance.now() / 1000); });
  }
  resize() {
    const r = this.canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    if (!r.width || !r.height) return;
    this.w = r.width; this.h = r.height; this.dpr = dpr;
    this.canvas.width = Math.round(r.width * dpr); this.canvas.height = Math.round(r.height * dpr);
    this.layout?.(); this.dirty = true;
  }
  frame(t) {
    if (!this.w) return;
    this.step?.(t);
    if (still.matches ? !this.dirty : !this.dirty && t - this.last < 1 / this.fps - 0.004) return;
    this.dirty = false; this.last = t;
    this.g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); this.g.clearRect(0, 0, this.w, this.h);
    this.paint(still.matches ? 0 : t);
  }
}

export class Garden extends Stage {
  constructor(canvas, level, { pieces = [], hour = 12, signs = true, compass = false, sun = true, smile = false, room = 4.2 } = {}) {
    super(canvas);
    Object.assign(this, { level, pieces, hour, signs, compass, showSun: sun, smile, room });
    this.hops = new Map(); this.drops = new Map(); this.mask = document.createElement('canvas'); this.scratch = document.createElement('canvas');
    this.score();
  }
  layout() { this.L = new Layout(this.w, this.h, this.level.cols, this.level.rows, this.room); this.L.dpr = this.dpr; this.onLayout?.(); }
  load(level, pieces) { this.level = level; this.pieces = pieces; this.drag = null; this.nudge = null; this.won = null; this.hops.clear(); this.drops.clear(); this.score(); if (this.w) this.layout(); this.dirty = true; }
  setHour(h) { this.hour = h; this.dirty = true; }
  /** The pieces as they would stand if the one being dragged were dropped now. */
  standing() {
    if (!this.drag) return this.pieces.filter(onBoard);
    return this.pieces.flatMap((p, i) => (i !== this.drag.i ? (onBoard(p) ? [p] : []) : this.drag.over ? [{ kind: p.kind, ...this.drag.over }] : []));
  }
  score() {
    const before = this.happy;
    this.lit = litMasks(this.level, this.standing());
    this.happy = this.level.plants.map((p, i) => isHappy(p, this.lit[i]));
    if (before?.length === this.happy.length) this.happy.forEach((h, i) => { if (h && !before[i]) this.hops.set(i, performance.now() / 1000); });
    this.dirty = true;
  }
  free(t, i) { return t && ![...this.level.plants, ...this.level.scenery, ...this.pieces.filter((_, k) => k !== i)].some((x) => key(x) === key(t)); }

  castShadows(sun, casts) {
    const strength = clamp((sun.elevation - 9) / 7, 0, 1);
    if (!casts.length || strength < 0.02) return;
    const L = this.L, g = this.g, q = this.dpr * 0.5, m = this.mask, W = Math.ceil(this.w * q), H = Math.ceil(this.h * q);
    if (m.width !== W || m.height !== H) { m.width = W; m.height = H; }
    const k = m.getContext('2d'), high = clamp((sun.elevation - 10) / 50, 0, 1), depth = strength * (0.78 + 0.22 * high);
    k.setTransform(1, 0, 0, 1, 0, 0); k.globalCompositeOperation = 'source-over'; k.shadowColor = 'transparent'; k.fillStyle = '#fff'; k.fillRect(0, 0, W, H);
    k.globalCompositeOperation = 'darken';
    // Only the blurred shadow of each shape lands on the mask; the shape itself is drawn far off to the left.
    const away = W + 400, dir = { x: -sun.toward.x, y: -sun.toward.y };
    const pass = (blur, stops) => {
      k.shadowBlur = blur * q * 2; k.shadowOffsetX = away; k.shadowColor = C.shade;
      for (const pts of casts) {
        const along = pts.map((p) => p.x * dir.x + p.y * dir.y), lo = Math.min(...along), hi = Math.max(...along), base = pts[0], d0 = along[0];
        const at = (s) => L.ground({ x: base.x + dir.x * (s - d0), y: base.y + dir.y * (s - d0) }), s = at(lo), e = at(hi);
        k.setTransform(q, 0, 0, q, -away, 0);
        const f = k.createLinearGradient(s.x, s.y, e.x, e.y); stops.forEach(([o, al]) => f.addColorStop(o, `rgba(0,0,0,${al})`));
        trace(k, pts.map((p) => L.ground(p))); k.fillStyle = f; k.fill();
      }
    };
    pass(L.a * (0.2 - 0.08 * high), [[0, depth * 0.7], [1, depth * 0.42]]);
    pass(L.a * 0.06, [[0, depth * 0.6], [0.4, depth * 0.35], [0.7, 0]]);
    g.save(); trace(g, [L.iso(0, 0), L.iso(L.cols, 0), L.iso(L.cols, L.rows), L.iso(0, L.rows)]); g.clip();
    g.globalCompositeOperation = 'multiply'; g.drawImage(m, 0, 0, this.w, this.h); g.restore();
  }

  paint(t) {
    const { g, L, level } = this, standing = this.standing(), sun = sunAt(level.lat, level.decl, this.hour), now = performance.now() / 1000;
    const look = level.look ?? 'spring'; drawIsland(g, L, look);
    const top = [L.iso(0, 0), L.iso(L.cols, 0), L.iso(L.cols, L.rows), L.iso(0, L.rows)];
    const low = 1 - clamp((sun.elevation - 8) / 34, 0, 1);
    if (look === 'winter') {
      // Snow stays icy through the day and blushes only near sunrise and sunset, as in the app.
      const blush = 1 - clamp((sun.elevation - 5) / 15, 0, 1); g.save(); g.globalAlpha = blush * 0.5; poly(g, top, '#FFD9BD'); g.restore();
    } else if (low > 0.01) { g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = low * 0.55; poly(g, top, '#FFD69E'); g.restore(); }
    const cast = (s, v) => { const o = origin(level, s), h = HEIGHT[s.kind], sq = [o, { x: o.x + 1, y: o.y }, { x: o.x + 1, y: o.y + 1 }, { x: o.x, y: o.y + 1 }]; return hull([...sq, ...sq.map((p) => ({ x: p.x + v.x * h, y: p.y + v.y * h }))]); };
    const casters = [...level.scenery, ...standing].filter((s) => HEIGHT[s.kind] > 0);
    // A held piece shows every hour's shadow at once, so you can see its whole day.
    if (this.drag?.over) {
      g.save(); trace(g, top); g.clip();
      for (const h of HOURS) { const s = sunAt(level.lat, level.decl, h); if (s.lit) poly(g, cast({ kind: this.pieces[this.drag.i].kind, ...this.drag.over }, s.shadow).map((p) => L.ground(p)), 'rgba(60,70,145,0.1)'); }
      g.restore();
    }
    this.castShadows(sun, sun.elevation > 0 ? casters.map((s) => cast(s, sun.shadow)) : []);
    if (this.invite) for (const { c, r } of this.pieces.filter(onBoard)) {
      const beat = 0.5 + 0.5 * Math.sin(t * 4); trace(g, [L.iso(c, r), L.iso(c + 1, r), L.iso(c + 1, r + 1), L.iso(c, r + 1)]);
      g.fillStyle = `rgba(255,201,60,${0.55 + 0.35 * beat})`; g.fill(); g.lineWidth = 2.5; g.lineJoin = 'round'; g.strokeStyle = C.sunDeep; g.stroke();
    }
    if (this.drag?.over) {
      const { c, r } = this.drag.over; trace(g, [L.iso(c, r), L.iso(c + 1, r), L.iso(c + 1, r + 1), L.iso(c, r + 1)]);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.stroke();
    }
    if (this.picked !== null && this.picked !== undefined) {
      const beat = t ? 0.5 + 0.5 * Math.sin(t * 5) : 0.5, held = this.pieces[this.picked];
      for (let r = 0; r < L.rows; r++) for (let c = 0; c < L.cols; c++) {
        const own = c === held.c && r === held.r; if (!own && !this.free({ c, r }, this.picked)) continue;
        trace(g, [L.iso(c, r), L.iso(c + 1, r), L.iso(c + 1, r + 1), L.iso(c, r + 1)]);
        g.fillStyle = own ? `rgba(255,201,60,${0.55 + 0.3 * beat})` : `rgba(255,255,255,${0.2 + 0.16 * beat})`; g.fill();
        g.lineWidth = own ? 2.5 : 1.5; g.strokeStyle = own ? C.sunDeep : 'rgba(255,255,255,0.75)'; g.stroke();
      }
    }
    // A hint: the tile, and the piece on it, faintly.
    if (this.nudge) {
      const { c, r } = this.nudge, beat = t ? 0.5 + 0.5 * Math.sin(t * 4) : 0.5; trace(g, [L.iso(c, r), L.iso(c + 1, r), L.iso(c + 1, r + 1), L.iso(c, r + 1)]);
      g.fillStyle = `rgba(255,201,60,${0.55 + 0.35 * beat})`; g.fill(); g.lineWidth = 2.5; g.lineJoin = 'round'; g.strokeStyle = C.sunDeep; g.stroke();
    }
    if (this.compass) {
      const o = L.iso(L.cols / 2, L.rows / 2); g.font = `800 ${Math.max(12, L.a * 0.38)}px Nunito, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(59,51,80,0.62)';
      for (const [n, e, d] of [['N', L.iso(L.cols / 2, 0), 0], ['E', L.iso(L.cols, L.rows / 2), 1], ['S', L.iso(L.cols / 2, L.rows), 1], ['W', L.iso(0, L.rows / 2), 0]]) {
        const x = e.x - o.x, y = e.y - o.y, len = Math.hypot(x, y); g.fillText(n, e.x + x / len * L.a * 0.75, e.y + y / len * L.a * 0.75 + d * L.thick * 0.6);
      }
    }
    const things = [...level.scenery.map((s) => ({ ...s, what: 'piece' })), ...this.pieces.map((p, i) => ({ ...p, what: 'piece', i })).filter((p) => onBoard(p) && p.i !== this.drag?.i), ...(this.nudge ? [{ ...this.nudge, what: 'ghost' }] : []), ...level.plants.map((p, i) => ({ ...p, what: 'plant', i }))]
      .sort((a, b) => a.c + a.r - b.c - b.r || a.c - b.c);
    for (const th of things) {
      const at = L.mid(th);
      if (th.what === 'ghost') { g.save(); g.globalAlpha = 0.55; drawPiece(g, th.kind, at, L, 0, t, look); g.restore(); } else if (th.what === 'piece') {
        const q = (now - (this.drops.get(th.i) ?? -9)) / 0.7, air = !still.matches && th.i !== undefined && q >= 0 && q < 1 ? L.a * 1.4 * Math.exp(-5 * q) * Math.abs(Math.cos(q * 2.6 * Math.PI)) : 0;
        const nudge = this.invite && th.i !== undefined && t ? L.a * 0.22 * Math.max(0, Math.sin((t % 2.6) * 7)) * (t % 2.6 < 0.9 ? 1 : 0) : 0;
        drawPiece(g, th.kind, at, L, air + nudge, t, look);
      } else {
        const p = centre(level, th), dark = sun.lit && casters.some((k) => covers(p, origin(level, k), { x: sun.shadow.x * HEIGHT[k.kind], y: sun.shadow.y * HEIGHT[k.kind] }));
        // Scored on its whole day, or with smile 'lit' on whether the sun is on it right now.
        const opts = { happy: this.smile === 'lit' ? !dark : this.smile || this.happy[th.i], sway: t ? Math.sin(t * 1.7 + th.i * 1.3) : 0, hop: this.hop(th.i, now) };
        if (dark) this.shaded(at, () => drawPlant(this.sg, th.kind, { x: L.a * 1.6, y: L.a * 3.2 }, L.a, opts)); else drawPlant(g, th.kind, at, L.a, opts);
      }
    }
    weather(g, this.w, this.h, L.a, look, t);
    if (this.signs) this.paintSigns();
    if (this.showSun) { const s = L.sun(sun), bob = t ? Math.sin(t * 1.5) * L.sunR * 0.08 : 0; this.sunSpot = s; drawSun(g, s.x, s.y + bob, L.sunR, { dim: !sun.lit }); }
    if (this.won) this.confetti(now - this.won);
  }
  /** A thing standing in someone else's shadow is painted a little cooler and darker. */
  shaded(at, draw) {
    const L = this.L, s = this.scratch, W = Math.ceil(L.a * 3.2 * this.dpr), H = Math.ceil(L.a * 3.8 * this.dpr);
    if (s.width !== W || s.height !== H) { s.width = W; s.height = H; }
    this.sg = s.getContext('2d'); this.sg.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); this.sg.globalCompositeOperation = 'source-over'; this.sg.clearRect(0, 0, W, H);
    draw(); this.sg.globalCompositeOperation = 'source-atop'; this.sg.fillStyle = 'rgba(70,80,160,0.22)'; this.sg.fillRect(0, 0, W, H);
    this.g.drawImage(s, at.x - L.a * 1.6, at.y - L.a * 3.2, W / this.dpr, H / this.dpr);
  }
  hop(i, now) {
    if (still.matches) return 0;
    let h = 0; const p = (now - (this.hops.get(i) ?? -9)) / 0.45; if (p >= 0 && p < 1) h += Math.sin(p * Math.PI) * 0.45;
    if (this.won) { const q = now - this.won - i * 0.12; if (q >= 0 && q < 1.6) h += Math.abs(Math.sin(q / 0.4 * Math.PI)) * 0.5 * (1 - q / 1.6); }
    return this.L.a * h;
  }
  paintSigns() {
    const { g, L, level } = this, a = L.a, day = HOURS.map((_, i) => i).filter((i) => this.daylight & (1 << i));
    const body = (p) => { const m = L.mid(p), top = a * PLANT_TOP[p.kind]; return { x: m.x - a * 0.55, y: m.y - top, w: a * 1.1, h: top }; };
    const size = Math.max(12, a * 0.44); g.font = `900 ${size}px Nunito, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const d = Math.max(2.3, a * 0.08), step = d * 2.55;
    const texts = level.plants.map((p) => (p.kind === 'morningGlory' ? 'AM ' : p.kind === 'primrose' ? 'PM ' : '') + (p.lo === p.hi ? p.lo : `${p.lo}–${p.hi}`));
    const sizes = texts.map((t) => ({ w: Math.max(g.measureText(t).width, day.length * step) + 16, h: size * 1.12 + d * 2 + 9 }));
    const key = `${L.w}x${L.h}:${sizes.map((z) => Math.round(z.w)).join()}`;
    if (this._signsFor !== level || this._signsKey !== key) { this._signsFor = level; this._signsKey = key; this._signs = placeSigns(level.plants, level.plants.map(body), sizes, a, L.w, L.h); }
    for (const i of level.plants.map((_, i) => i).sort((x, y) => level.plants[x].c + level.plants[x].r - level.plants[y].c - level.plants[y].r)) {
      const plant = level.plants[i], ok = this.happy[i], text = texts[i], b = this._signs[i], { w, h } = b;
      const fill = ok ? C.good : C.card;
      if (needsStalk(b, a)) rope(g, 2.5, fill, () => { const [p, q] = stalk(b); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); });
      g.save(); g.shadowColor = 'rgba(40,40,90,0.22)'; g.shadowBlur = 6 * this.dpr; g.shadowOffsetY = 2 * this.dpr; pill(g, b.x, b.y, w, h, 13, fill); g.restore();
      g.fillStyle = ok ? '#fff' : C.ink; g.fillText(text, b.x + w / 2, b.y + size * 0.98);
      day.forEach((hr, k) => {
        const counts = windowOf(plant.kind) & (1 << hr), r = !counts ? d * 0.55 : Math.abs(HOURS[hr] - this.hour) < 0.5 ? d * 1.35 : d;
        dot(g, b.x + w / 2 - day.length * step / 2 + step * (k + 0.5), b.y + h - d - 5, r, !counts ? (ok ? 'rgba(255,255,255,0.5)' : 'rgba(59,51,80,0.28)') : this.lit[i] & (1 << hr) ? (ok ? '#FFEB80' : C.sunDeep) : C.night);
      });
    }
  }
  get daylight() { if (this._for !== this.level) { this._for = this.level; this._day = daylight(this.level); } return this._day; }
  confetti(t) {
    if (still.matches || t > 3.2) return;
    const g = this.g, colours = [C.sun, '#FF8CB3', C.leafLight, C.water, C.lavender, '#fff'];
    for (let i = 0; i < 70; i++) {
      const s = Math.sin(i * 91.7) * 0.5 + 0.5, u = Math.sin(i * 47.3) * 0.5 + 0.5, late = t - u * 0.5; if (late < 0) continue;
      const x = this.w / 2 + (s - 0.5) * this.w * 0.95 * Math.min(1, late * 1.6), y = this.h * 0.42 - Math.sin(Math.min(late * 1.5, 1.57)) * this.h * (0.2 + u * 0.22) + late * late * this.h * 0.11;
      g.save(); g.globalAlpha = clamp(3.2 - t, 0, 1); g.translate(x, y); g.rotate(late * (3 + u * 5) + i); g.fillStyle = colours[i % 6]; g.fillRect(-5, -3 * Math.cos(late * 7 + i), 10, 6 * Math.cos(late * 7 + i)); g.restore();
    }
  }
}

/* ---------- Signs: each one by its own plant (the same rules as BubblePlacement.swift in the app) ---------- */

const gapOf = (r, s) => Math.hypot(Math.max(0, r.x - s.x - s.w, s.x - r.x - r.w), Math.max(0, r.y - s.y - s.h, s.y - r.y - r.h));
const into = (p, r, ix, iy) => ({ x: clamp(p.x, r.x + ix, r.x + r.w - ix), y: clamp(p.y, r.y + iy, r.y + r.h - iy) });
const mid = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
const needsStalk = (s, a) => gapOf(s, s.body) > Math.max(6, a * 0.2);
const stalk = (s) => { const end = into(mid(s), s.body, s.body.w * 0.3, 2); return [into(end, s, Math.min(12, s.w / 3), 3), end]; };
const crosses = (s, r) => { const [p, q] = stalk(s); for (let k = 1; k < 12; k++) { const x = p.x + (q.x - p.x) * k / 12, y = p.y + (q.y - p.y) * k / 12; if (x > r.x + 1 && x < r.x + r.w - 1 && y > r.y + 1 && y < r.y + r.h - 1) return true; } return false; };
const shared = (r, s, a) => { const w = Math.min(r.x + r.w, s.x + s.w) - Math.max(r.x, s.x) - 2, h = Math.min(r.y + r.h, s.y + s.h) - Math.max(r.y, s.y) - 2; return w > 0 && h > 0 ? 0.05 + w * h / (a * a) : 0; };
const unclear = (s, body, a) => {
  const c = mid(s), own = mid(s.body), other = mid(body);
  if (Math.abs(c.x - own.x) <= a * 0.25 && c.y <= own.y) return false;
  if (Math.hypot(c.x - other.x, c.y - other.y) < Math.hypot(c.x - own.x, c.y - own.y)) return true;
  return Math.min(s.x + s.w, body.x + body.w) - Math.max(s.x, body.x) > a * 0.35 && c.y > other.y && s.y - body.y - body.h < a * 0.7;
};

export function placeSigns(plants, bodies, sizes, a, W, H) {
  const start = bodies.map((b, i) => ({ ...sizes[i], x: b.x + b.w / 2 - sizes[i].w / 2, y: Math.max(2, b.y - sizes[i].h - 4), body: b }));
  const far = (s, i) => Math.abs(s.x - start[i].x) / a * 0.5 + Math.abs(s.y - start[i].y) / a * 0.4 + Math.max(0, gapOf(s, s.body) / a - 0.2) * 2 + (mid(s).y > s.body.y + s.body.h ? 0.8 : 0);
  const cost = (s, i, all) => {
    let c = far(s, i) + shared(s, s.body, a) * 20; const line = needsStalk(s, a), own = gapOf(s, s.body);
    all.forEach((o, j) => {
      if (j === i) return;
      c += shared(s, o, a) * 60 + shared(s, o.body, a) * 30;
      if (line && (crosses(s, o.body) || crosses(s, o))) c += 25;
      if (needsStalk(o, a) && crosses(o, s)) c += 25;
      if (line && gapOf(s, o.body) <= own) c += 6;
      if (unclear(s, o.body, a)) c += 2.5;
    });
    return c;
  };
  const settle = (order) => {
    const out = start.slice();
    for (let round = 0, moved = true; round < 5 && moved; round++) {
      moved = false;
      for (const i of order) {
        let best = out[i], low = cost(best, i, out); if (!low) continue;
        const b = bodies[i], lowest = (b.y + b.h + 4 - start[i].y) / a, ups = [0];
        for (let k = 1; k <= 10; k++) ups.push(-0.2 * k);
        for (let v = 0.2; v < lowest; v += 0.2) ups.push(v);
        ups.push(lowest);
        for (const dy of ups) for (let dx = -2.6; dx <= 2.61; dx += 0.13) {
          const s = { ...start[i], x: start[i].x + dx * a, y: start[i].y + dy * a };
          if (s.x < 2 || s.x + s.w > W - 2 || s.y < 2 || s.y + s.h > H - 2 || far(s, i) >= low) continue;
          const c = cost(s, i, out); if (c < low - 0.001) { best = s; low = c; }
        }
        if (best !== out[i]) { out[i] = best; moved = true; }
      }
    }
    return out;
  };
  const back = plants.map((_, i) => i).sort((x, y) => plants[x].c + plants[x].r - plants[y].c - plants[y].r || x - y);
  const left = plants.map((_, i) => i).sort((x, y) => bodies[x].x - bodies[y].x || x - y);
  let best = start, total = Infinity;
  for (const order of [back, [...back].reverse(), left, [...left].reverse(), ...back.map((_, k) => [...back.slice(k), ...back.slice(0, k)])]) {
    const tried = settle(order), sum = tried.reduce((n, s, i) => n + cost(s, i, tried), 0);
    if (sum < total - 0.001) { best = tried; total = sum; }
    if (total < 0.8) break;
  }
  return best;
}

/* ---------- My Garden: a crowded island that plants itself ---------- */

export class Patch extends Stage {
  constructor(canvas, items, { side = 5, pots = ['terracotta'], asleep = false, look = 'spring' } = {}) { super(canvas); Object.assign(this, { items, side, pots, asleep, look, hops: new Map() }); }
  layout() { this.L = new Layout(this.w, this.h, this.side, this.side, 4.7); this.L.dpr = this.dpr; }
  seen(e) { if (!this.start && e.intersectionRatio >= 0) this.waiting = true; }
  step(t) { if (this.waiting && this.canvas.getBoundingClientRect().top < innerHeight * 0.72) { this.waiting = false; this.start = t; } }
  hit(x, y) {
    let best = null, near = this.L.a * 0.95;
    this.items.forEach((it) => { const m = this.L.mid(it), d = Math.hypot(m.x - x, (m.y - this.L.a * 0.75 - y) * 0.75); if (d < near) { near = d; best = it; } });
    return best;
  }
  poke(it) { if (it) this.hops.set(it, performance.now() / 1000); this.named = it; this.dirty = true; }
  paint(t) {
    const { g, L } = this, now = performance.now() / 1000; drawIsland(g, L, this.look);
    const items = [...this.items].sort((a, b) => a.c + a.r - b.c - b.r || a.c - b.c);
    for (const it of items) {
      const n = this.items.indexOf(it), age = still.matches ? 9 : this.start === undefined ? -1 : t - this.start - n * 0.075; if (age <= 0) continue;
      const q = Math.min(1, age / 0.6), grow = q === 1 ? 1 : 1 + 2.2 * Math.pow(q - 1, 3) + 1.2 * Math.pow(q - 1, 2), p = (now - (this.hops.get(it) ?? -9)) / 0.5, at = L.mid(it);
      g.save(); g.translate(at.x, at.y); g.scale(grow, grow); g.translate(-at.x, -at.y);
      drawItem(g, it.kind, at, L, L.a, { look: this.look, time: t, sway: t ? Math.sin(t * 1.6 + n * 1.1) : 0, hop: p >= 0 && p < 1 && !still.matches ? Math.sin(p * Math.PI) * L.a * 0.55 : 0, pot: this.pots[n % this.pots.length] });
      g.restore();
    }
    drawSun(g, this.w - L.a * 1.5, L.a * 1.5, L.sunR);
    weather(g, this.w, this.h, L.a, this.look, t);
    if (this.named) {
      const m = L.mid(this.named), size = Math.max(14, L.a * 0.42); g.font = `900 ${size}px Nunito, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const w = g.measureText(this.named.name).width + 26, x = clamp(m.x, w / 2 + 2, this.w - w / 2 - 2), y = Math.max(size, m.y - L.a * 2.9);
      g.save(); g.shadowColor = 'rgba(40,40,90,0.25)'; g.shadowBlur = 10 * this.dpr; g.shadowOffsetY = 3 * this.dpr; pill(g, x - w / 2, y - size * 0.9, w, size * 1.8, 99, '#fff'); g.restore();
      g.fillStyle = C.ink; g.fillText(this.named.name, x, y + 1);
    }
  }
}

/* ---------- The sun goes to bed ---------- */

const sleeper = new Image(); sleeper.src = 'assets/fern-asleep.svg';
export class Bedtime extends Stage {
  paint(t) {
    const { g, w, h } = this, r = clamp(w * 0.075, 44, 84), x = w / 2, hill = (u) => h - h * 0.2 - Math.sin(u / w * Math.PI) * h * 0.24;
    for (let k = 0; k < 46; k++) { const u = Math.abs(Math.sin(k * 78.233) * 43758.5) % 1, v = Math.abs(Math.sin(k * 12.99) * 24634.6) % 1; if (Math.abs(u - 0.5) * w < r * 2.6) continue; g.globalAlpha = 0.45 + 0.4 * Math.sin((t || 1) * (0.6 + v) + k); dot(g, u * w, v * h * 0.5, 0.9 + (k % 3) * 0.5, k % 5 ? '#fff' : '#FFE9A8'); } g.globalAlpha = 1;
    for (const [lift, colour] of [[0, '#4F8F55'], [h * 0.1, '#3F7A4B']]) {
      g.beginPath(); g.moveTo(0, h); for (let u = 0; u <= w + 20; u += 20) g.lineTo(u, hill(Math.min(u, w)) + lift); g.lineTo(w, h); g.closePath(); g.fillStyle = colour; g.fill();
    }
    if (sleeper.complete && sleeper.naturalWidth) { const s = r * 3.1, breath = t ? 1 + Math.sin(t * 1.1) * 0.012 : 1; g.drawImage(sleeper, x - s / 2, hill(x) + h * 0.16 + r * 0.45 - s * breath, s, s * breath); } else sleeper.onload = () => { this.dirty = true; };
    g.font = `900 ${r * 0.34}px Nunito, sans-serif`; g.fillStyle = '#fff'; g.textAlign = 'center';
    for (const k of [0, 1, 2]) { const q = t ? (t * 0.28 + k / 3) % 1 : 0.3 + k * 0.25; g.save(); g.globalAlpha = Math.sin(q * Math.PI) * 0.85; g.translate(x + r * (0.95 + q * 0.9), hill(x) - r * (1.5 + q * 1.5)); g.scale(0.7 + q * 0.7, 0.7 + q * 0.7); g.fillText('z', 0, 0); g.restore(); }
    const a = clamp(w * 0.036, 22, 42), row = w < 620 ? [['fern', 0.14], ['tulip', 0.3], ['daisy', 0.7], ['sunflower', 0.87]] : [['fern', 0.12], ['sunflower', 0.2], ['tulip', 0.29], ['lavender', 0.37], ['daisy', 0.63], ['rose', 0.71], ['morningGlory', 0.8], ['primrose', 0.88]];
    g.save(); row.forEach(([kind, u], i) => drawPlant(g, kind, { x: w * u, y: hill(w * u) + h * 0.09 + (i % 2) * a * 0.35 }, a, { sway: t ? Math.sin(t * 0.8 + i) * 0.6 : 0, asleep: true })); g.restore();
  }
}

export const level = (cols, rows, decl, plants, scenery = [], look = 'spring') => ({ cols, rows, lat: 40, decl, look, plants: plants.map(([kind, c, r, lo = 0, hi = 12]) => ({ kind, c, r, lo, hi })), scenery: scenery.map(([kind, c, r]) => ({ kind, c, r })) });
export { NAME, HOURS, daylight, bits, still };
