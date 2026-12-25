// Run before publishing. Every Daily must match the app's, be solvable, and score the same as in the app.
//   node tools/check.mjs <the app's dailies.json> <output of tools/parity>
import fs from 'node:fs';
import assert from 'node:assert/strict';

globalThis.matchMedia = () => ({ matches: true }); globalThis.Image = class {};
const { register } = await import('node:module');
register('data:text/javascript,' + encodeURIComponent(`export async function load(u, c, n) { return n(u, /\\/(garden|rules)\\.js/.test(u) ? { ...c, format: 'module' } : c); }`));
const { litMasks } = await import('../garden.js?v=29'), R = await import('../rules.js');
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), data = read(new URL('../assets/dailies.json', import.meta.url)), app = read(process.argv[2]);

assert.equal(data.days.length, app.length);
let slowest = 0;
const days = app.map((a, n) => {
  const [y, m, d] = a.date.split('-').map(Number), day = R.dayOf(data, new Date(y, m - 1, d, 23, 59)), l = a.level;
  assert.equal(day.number, n + 1); assert.deepEqual(day.kinds, l.inventory); assert.equal(day.level.decl, l.declination);
  assert.deepEqual(day.level.plants, l.plants.map((p) => ({ kind: p.species, c: p.tile.c, r: p.tile.r, lo: p.lo, hi: p.hi })));
  assert.deepEqual(day.level.scenery, l.scenery.map((s) => ({ kind: s.kind, c: s.tile.c, r: s.tile.r })));
  const t = performance.now(), all = R.solutions(day.level, day.kinds); slowest = Math.max(slowest, performance.now() - t);
  assert.ok(all.length, `${a.date} has no solution`); for (const s of all) assert.ok(R.isSolved(day.level, s));
  assert.ok(!R.isSolved(day.level, day.kinds.map((kind) => ({ kind, c: null, r: null }))));
  // Hints alone must always finish the garden, from an empty tray and from a wrong start.
  const taken = new Set([...day.level.plants, ...day.level.scenery].map((x) => `${x.c},${x.r}`)), free = [];
  for (let r = 0; r < l.rows; r++) for (let c = 0; c < l.cols; c++) if (!taken.has(`${c},${r}`)) free.push({ c, r });
  for (const start of [day.kinds.map((kind) => ({ kind, c: null, r: null })), day.kinds.map((kind, i) => ({ kind, ...free[(i * 5 + n) % free.length] }))]) {
    let steps = 0; const p = start.map((x) => ({ ...x }));
    while (!R.isSolved(day.level, p)) { const h = R.hint(p, all); assert.ok(h && ++steps < 12, `${a.date}: hints get stuck`); if (h.away >= 0) Object.assign(p[h.away], { c: null, r: null }); Object.assign(p[h.i], h.tile); }
  }
  return day;
});
let scored = 0, solved = 0;
for (const line of fs.readFileSync(process.argv[3], 'utf8').trim().split('\n')) {
  const [n, masks, won, ...spots] = line.split(' '), { level } = days[n], p = spots.map((s) => { const [kind, c, r] = s.split(':'); return { kind, c: +c, r: +r }; });
  assert.equal(litMasks(level, p).join(), masks, `Different sun in ${app[n].date}: ${spots}`); assert.equal(R.isSolved(level, p), won === '1'); scored++; solved += +won;
}
assert.equal(R.shareText({ number: 24, rows: ['0000', '0101', '1111'], moves: 3, hints: 0, par: 3 }), 'Fussy Fern #24\n😠😠😠😠\n😠😊😠😊\n😊😊😊😊\n3 moves. Fern has no complaints.\nfussyfern.com/play');
assert.equal(R.dayOf(data, new Date(2026, 10, 30)), null);
console.log(`${days.length} gardens match and can be solved (slowest search ${Math.round(slowest)} ms). ${scored} layouts scored the same as the app, ${solved} of them solved.`);
