// One address for the site: http, www, the game's old address and the workers.dev address all forward to it.
export default {
  fetch(request, env) {
    const url = new URL(request.url);
    const forward = ['www.fussyfern.com', 'sundialgarden.app', 'www.sundialgarden.app', 'sundial-garden-site.d-64b.workers.dev'];
    const insecure = url.hostname === 'fussyfern.com' && url.protocol === 'http:';
    if (insecure || forward.includes(url.hostname)) return Response.redirect(`https://fussyfern.com${url.pathname}${url.search}`, 301);
    return env.ASSETS.fetch(request);
  },
};
