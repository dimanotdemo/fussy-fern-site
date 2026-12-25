import { inbound } from './mail.js';
import { count } from './count.js';

// One address for the site: http, www, the game's old address and the workers.dev address all forward to it.
const FORWARD = ['www.fussyfern.com', 'sundialgarden.app', 'www.sundialgarden.app', 'sundial-garden-site.d-64b.workers.dev'];

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const insecure = url.hostname === 'fussyfern.com' && url.protocol === 'http:';
    if (insecure || FORWARD.includes(url.hostname)) return Response.redirect(`https://fussyfern.com${url.pathname}${url.search}`, 301);
    if (url.pathname === '/mail/inbound') return inbound(request, env);
    if (url.pathname === '/count') return count(request, env, ctx);
    const found = await env.ASSETS.fetch(request), page = new Response(found.body, found), lasting = url.searchParams.has('v') || url.pathname.startsWith('/assets/fonts/');
    if (found.ok && lasting) page.headers.set('cache-control', 'public, max-age=31536000, immutable');
    // no-transform keeps Cloudflare from adding its analytics script: the privacy policy promises no tracking.
    else if ((found.headers.get('content-type') || '').includes('text/html')) page.headers.set('cache-control', 'public, max-age=0, must-revalidate, no-transform');
    // Previews (any address but the real one) stay out of search engines.
    if (url.hostname !== 'fussyfern.com') page.headers.set('x-robots-tag', 'noindex, nofollow');
    return page;
  },
};
