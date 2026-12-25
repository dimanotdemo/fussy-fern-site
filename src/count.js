// Adds one to a daily total: how often today's garden was opened, started, solved and shared, and the App Store link tapped.
// The totals are all that is kept: no address, no browser, no time of day, nothing to tell one player from another.
// The privacy page promises exactly this. Read them with tools/counts.sh.
const EVENTS = ['opened', 'started', 'solved', 'shared', 'store'];

export async function count(request, env, ctx) {
  const url = new URL(request.url), [event, garden] = [url.searchParams.get('event'), Number(url.searchParams.get('garden'))];
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } });
  if (request.headers.get('origin') !== url.origin || !EVENTS.includes(event) || !Number.isInteger(garden) || garden < 1 || garden > 800) return new Response(null, { status: 400 });
  // The day is the one in California, where the numbers are read. Previews are counted apart from the real site.
  const day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }), site = url.hostname === 'fussyfern.com' ? 'live' : 'preview';
  ctx.waitUntil(env.COUNTS.prepare('INSERT INTO counts VALUES (?, ?, ?, ?, 1) ON CONFLICT DO UPDATE SET total = total + 1').bind(site, day, garden, event).run().catch((e) => console.error('count', e.message)));
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
}
