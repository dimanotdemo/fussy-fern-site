// The rules of the Daily that are not drawing: which garden is today's, hints, and the result people share.
// The app follows the same share text, so change it in both places or in neither.
import { level, litMasks, isHappy, seasonOf } from './garden.js?v=29';

const key = (t) => `${t.c},${t.r}`;
export const placed = (p) => p.c !== null;

/** The garden for a date on the player's own calendar. Number 1 is the first Daily, December 1, 2026. */
export function dayOf(data, date) {
  const [y, m, d] = data.start.split('-').map(Number);
  const i = Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(y, m - 1, d)) / 864e5), day = data.days[i];
  if (!day) return null;
  const [cols, rows, decl, plants, scenery, pieces] = day, name = ([k, ...rest]) => [data.kinds[k], ...rest];
  return { number: i + 1, level: level(cols, rows, decl, plants.map(name), scenery.map(name), seasonOf(date.getMonth())), kinds: pieces.map((k) => data.kinds[k]) };
}

const happyAll = (level, masks) => level.plants.every((p, i) => isHappy(p, masks[i]));
export const isSolved = (level, pieces) => pieces.every(placed) && happyAll(level, litMasks(level, pieces));

/** Up to `cap` ways to solve a garden, each a list of { kind, c, r }. */
export function solutions(level, kinds, cap = 60) {
  const taken = new Set([...level.plants, ...level.scenery].map(key)), free = [], order = [...kinds].sort(), seen = {}, found = [];
  for (let r = 0; r < level.rows; r++) for (let c = 0; c < level.cols; c++) if (!taken.has(`${c},${r}`)) free.push({ c, r });
  const mask = (kind, j) => (seen[kind + j] ??= litMasks(level, [{ kind, ...free[j] }]));
  // Another piece only ever takes sun away, so a plant that is already too dark rules the whole branch out.
  const alive = (m) => level.plants.every((p, i) => isHappy({ ...p, hi: 99 }, m[i]));
  const go = (n, m, used) => {
    if (found.length >= cap) return;
    if (n === order.length) { if (happyAll(level, m)) found.push(order.map((kind, i) => ({ kind, ...free[used[i]] }))); return; }
    for (let j = n && order[n] === order[n - 1] ? used[n - 1] + 1 : 0; j < free.length; j++) {
      if (used.includes(j)) continue;
      const x = mask(order[n], j), next = m.map((v, i) => v & x[i]);
      if (alive(next)) go(n + 1, next, [...used, j]);
    }
  };
  go(0, litMasks(level, []), []);
  return found;
}

/** The next step toward the solution closest to what already stands: which piece (by index) goes on which tile, and who has to leave that tile. */
export function hint(pieces, answers) {
  const fits = (s, p) => placed(p) && s.some((q) => q.kind === p.kind && q.c === p.c && q.r === p.r);
  const score = (s) => pieces.filter((p) => fits(s, p)).length;
  const best = answers.reduce((a, b) => (score(b) > score(a) ? b : a)), step = best.find((q) => !pieces.some((p) => p.kind === q.kind && p.c === q.c && p.r === q.r));
  if (!step) return null;
  const same = pieces.map((p, i) => ({ p, i })).filter(({ p }) => p.kind === step.kind);
  const i = (same.find(({ p }) => !placed(p)) ?? same.find(({ p }) => !fits(best, p))).i, away = pieces.findIndex((p, k) => k !== i && p.c === step.c && p.r === step.r);
  return { i, tile: { c: step.c, r: step.r }, away };
}

export const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export function verdict({ moves, hints, par }) {
  if (hints) return hints === 1 ? 'Fern saw that hint.' : 'Fern saw those hints.';
  if (moves <= par) return 'Fern has no complaints.';
  if (moves <= par + 3) return 'Fern has one small note.';
  return 'Fern has several notes.';
}
export const tally = ({ moves, hints }) => count(moves, 'move') + (hints ? `, ${count(hints, 'hint')}` : '');
/** One row of faces per move, plants in the garden's own order; a long solve shows its last six. */
export const faces = (rows) => rows.slice(-6).map((row) => [...row].map((x) => (x === '1' ? '😊' : '😠')).join('')).join('\n');
export const shareText = (r) => `Fussy Fern #${r.number}\n${faces(r.rows)}\n${tally(r)}. ${verdict(r)}\nfussyfern.com/play`;
