import { Garden, level, NAME, still, paintMoods } from './garden.js?v=29';
import { board, dial, report, wish, cap } from './board.js?v=2';
import { dayOf, solutions, hint, isSolved, placed, count, tally, verdict, shareText } from './rules.js?v=2';

const $ = (s) => document.querySelector(s), box = $('#play'), say = $('#say'), fern = $('.meet'), tray = $('#tray');
const PRACTICE = { level: level(4, 4, 0, [['fern', 1, 1, 0, 6]]), kinds: ['tree'] };

/* Kept in this browser only. Playing works without it, for example in a private window. */
const keep = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* not saved */ } } };

const data = await (await fetch('assets/dailies.json?v=2')).json().catch(() => null);
let today = data && dayOf(data, new Date()), practice = false, state = null, past = [], answers = null;

const garden = new Garden($('#play canvas'), today?.level ?? PRACTICE.level, { hour: 12, compass: true }); garden.fps = 60;
const day = dial(garden, { range: $('#hour'), time: $('#clock'), run: $('#run') }); day.set(12);
const mood = (happy) => { fern.src = `assets/fern-${happy ? 'happy' : 'fussy'}.svg`; };
const waiting = (kinds) => kinds.map((kind) => ({ kind, c: null, r: null }));
const row = () => garden.happy.map((h) => (h ? '1' : '0')).join('');

function save() { if (!practice) keep.set('fern-today', { number: today.number, pieces: garden.pieces, moves: state.moves, hints: state.hints, rows: state.rows, solved: state.solved }); }

/** Adds one to a daily total on our site (src/count.js), once per garden in this browser. Only what happened is sent, never who or how. */
const told = keep.get('fern-counted');
let counted = told?.number === today?.number ? told.events : [];
function tell(event) {
  if (practice || counted.includes(event)) return;
  counted = [...counted, event]; keep.set('fern-counted', { number: today.number, events: counted });
  try { navigator.sendBeacon(`count?event=${event}&garden=${today.number}`); } catch { /* not counted */ }
}

/** The line in Fern's bubble: the first plant that is not happy yet. */
function speak() {
  const cross = report(garden).find((r) => !r.ok), left = garden.pieces.filter((p) => !placed(p));
  if (state.solved) say.textContent = practice ? 'Happy fern! Today\'s garden has more plants, all with opinions.' : 'Everybody is happy. Play the day and watch the shadows.';
  else if (left.length === garden.pieces.length) say.textContent = practice ? 'This fern gets 7\u00a0hours of sun and wants 6\u00a0at\u00a0most. Give it some shade.' : `${count(garden.level.plants.length, 'fussy plant')}, ${count(garden.pieces.length, 'piece')}. Give every plant the hours of sun on its sign.`;
  else if (cross) say.textContent = wish(cross);
  else say.textContent = `Everybody is happy, but the ${NAME[left[0].kind]} needs a spot too.`;
}
function show() {
  const list = report(garden); mood(list.every((r) => r.ok) && state.solved); speak();
  $('#plants').replaceChildren(...list.map(({ p, h, ok }) => { const li = document.createElement('li'), range = p.lo === p.hi ? p.lo : `${p.lo} to ${p.hi}`, when = p.kind === 'morningGlory' ? ' before noon' : p.kind === 'primrose' ? ' after noon' : ''; li.textContent = `${cap(NAME[p.kind])}, row ${p.r + 1}, column ${p.c + 1}: wants ${range} sunny hours${when}, gets ${h}, ${ok ? 'happy' : 'not happy'}.`; return li; }));
  $('#undo').disabled = !past.length; $('#again').disabled = !garden.pieces.some(placed); $('#hint').textContent = garden.nudge && !practice ? 'Place it' : 'Hint';
  $('#working').hidden = state.solved; $('#onward').hidden = !(practice && state.solved); $('#skip').hidden = !practice; $('.tools').hidden = practice; $('#done').hidden = practice || !state.solved;
  if (state.solved && !practice) {
    const r = result(); $('#done-title').textContent = verdict(r); $('#done-tally').textContent = `${tally(r)}. The fewest possible is ${r.par}.`;
    paintMoods($('#faces'), garden.level.plants, r.rows.slice(-6)); $('#faces').setAttribute('aria-label', `The plants after ${r.rows.length > 6 ? 'your last 6 moves' : 'each move'}, ending with everybody happy`);
  }
}
const result = () => ({ number: today.number, moves: state.moves, hints: state.hints, rows: state.rows, par: garden.pieces.length });

/** After a piece went somewhere. Back into the tray is free, just like in the app. */
function moved(i, before) {
  past.push({ pieces: before, moves: state.moves, rows: state.rows });
  if (placed(garden.pieces[i])) { tell('started'); state = { ...state, moves: state.moves + 1, rows: [...state.rows, row()] }; }
  state.solved = isSolved(garden.level, garden.pieces); if (state.solved) { tell('solved'); finish(); } show(); save();
}
function finish() {
  past = []; garden.won = performance.now() / 1000; pieces.lock(true); if (practice) keep.set('fern-met', true);
  // The happy garden first, then the result, if that is further down the page.
  setTimeout(() => (practice ? $('#onward') : $('#done-title')).focus({ preventScroll: true }), 60);
  setTimeout(() => $(practice ? '#onward' : '#done').scrollIntoView({ block: 'nearest', behavior: still.matches ? 'auto' : 'smooth' }), 1400);
}
const pieces = board(garden, box, {
  tray, touched: day.stop, moved, poked: (k) => { say.textContent = wish(report(garden)[k]); },
  picked: (i) => { if (i === null) speak(); else say.textContent = placed(garden.pieces[i]) ? `Tap a new tile for the ${NAME[garden.pieces[i].kind]}, or tap it again to take it out.` : `Now tap a tile for the ${NAME[garden.pieces[i].kind]}.`; },
});

function open(trial) {
  practice = trial; past = []; answers = null; pieces.lock(false);
  const G = trial ? PRACTICE : today, saved = !trial && keep.get('fern-today'), mine = saved?.number === today?.number && saved.pieces?.length === G.kinds.length ? saved : null;
  pieces.load(G.level, mine ? mine.pieces : waiting(G.kinds)); state = { moves: mine?.moves ?? 0, hints: mine?.hints ?? 0, rows: mine?.rows ?? [], solved: false };
  state.solved = isSolved(G.level, garden.pieces); if (state.solved) pieces.lock(true);
  $('#title').textContent = trial ? 'A quick practice' : 'Today\'s garden'; $('#when').textContent = trial ? 'New here? One plant, one tree' : `${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}, #${today.number}`;
  garden.canvas.setAttribute('aria-label', trial ? 'The practice garden' : `Today's garden, ${G.level.cols} by ${G.level.rows} tiles`);
  $('#shared').textContent = ''; $('#copy').hidden = true; show(); tell('opened');
}

$('#undo').addEventListener('click', () => { const last = past.pop(); if (!last) return; pieces.set(last.pieces); state = { ...state, moves: last.moves, rows: last.rows }; show(); save(); });
$('#again').addEventListener('click', () => { past.push({ pieces: garden.pieces.map((p) => ({ ...p })), moves: state.moves, rows: state.rows }); pieces.set(waiting(garden.pieces.map((p) => p.kind))); state = { ...state, moves: 0, rows: [] }; show(); save(); });
// The first press shows where one piece belongs, the second puts it there.
$('#hint').addEventListener('click', () => {
  pieces.unpick(); answers ??= solutions(garden.level, garden.pieces.map((p) => p.kind)); const h = hint(garden.pieces, answers); if (!h) return; const { kind } = garden.pieces[h.i];
  if (!garden.nudge) { garden.nudge = { kind, ...h.tile }; garden.dirty = true; state.hints++; show(); save(); say.textContent = `The ${NAME[kind]} would do well on row ${h.tile.r + 1}, column ${h.tile.c + 1}.`; return; }
  const before = garden.pieces.map((p) => ({ ...p })), next = before.map((p) => ({ ...p })); if (h.away >= 0) next[h.away] = { ...next[h.away], c: null, r: null }; next[h.i] = { kind, ...h.tile };
  pieces.set(next); moved(h.i, before);
});
$('#skip').addEventListener('click', () => { keep.set('fern-met', true); open(false); });
$('#onward').addEventListener('click', () => { open(false); tray.firstElementChild?.focus({ preventScroll: true }); });
$('#share').addEventListener('click', async () => {
  const text = shareText(result()), note = $('#shared'); tell('shared');
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { return await navigator.share({ text }); } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); note.textContent = 'Copied. Paste it anywhere.'; } catch { const c = $('#copy'); c.hidden = false; c.value = text; c.focus(); c.select(); note.textContent = 'Copy this and paste it anywhere.'; }
});
// The App Store link, once there is one: <a data-store href=...>.
document.addEventListener('click', (e) => { if (e.target.closest?.('a[data-store]')) tell('store'); });
// Left open past midnight: a finished or untouched garden makes way for the new one; one in progress stays.
document.addEventListener('visibilitychange', () => { if (document.hidden || !data || practice) return; const now = dayOf(data, new Date()); if (now && now.number !== today?.number && (state.solved || !garden.pieces.some(placed))) { today = now; counted = []; open(false); } });

if (!today) { say.textContent = 'Today\'s garden did not load. Check your connection and open this page again.'; $('#working').hidden = true; } else open(!keep.get('fern-met') && !keep.get('fern-today'));
