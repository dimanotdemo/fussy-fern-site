// Makes assets/dailies.json from the app's own FussyFern/Resources/dailies.json, so both always show the same garden.
//   node tools/make-dailies.mjs <path to the app's dailies.json>
import fs from 'node:fs';

const app = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const kinds = ['fern', 'sunflower', 'lavender', 'morningGlory', 'primrose', 'wall', 'oak', 'pond', 'lantern', 'hedge', 'trellis', 'tree'];
const id = (k) => { const i = kinds.indexOf(k); if (i < 0) throw new Error(`Unknown kind: ${k}`); return i; };
const day = (n) => new Date(Date.parse(app[0].date) + n * 864e5).toISOString().slice(0, 10);

const days = app.map(({ date, par, level: l }, n) => {
  // The site counts days from the first one, scores at 40 degrees north and takes par as the number of pieces.
  if (date !== day(n)) throw new Error(`Day missing before ${date}`);
  if (l.latitude !== 40 || par !== l.inventory.length) throw new Error(`The site cannot show ${date} as the app does`);
  return [l.cols, l.rows, l.declination, l.plants.map((p) => [id(p.species), p.tile.c, p.tile.r, p.lo, p.hi]), l.scenery.map((s) => [id(s.kind), s.tile.c, s.tile.r]), l.inventory.map(id)];
});
fs.writeFileSync(new URL('../assets/dailies.json', import.meta.url), JSON.stringify({ start: app[0].date, kinds, days }));
console.log(`${days.length} gardens, ${app[0].date} to ${app.at(-1).date}`);
