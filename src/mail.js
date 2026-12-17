// Mail to help@fussyfern.com: Resend receives it and calls this address, which passes it on.
// Secrets (npx wrangler secret list): RESEND_API_KEY, RESEND_WEBHOOK_SECRET, FORWARD_TO.
const HELP = 'help@fussyfern.com';
const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** True when Resend signed this exact body within the last five minutes (Svix signatures, HMAC-SHA256). */
export async function signed(headers, body, secret, now = Date.now()) {
  const id = headers.get('svix-id'), time = headers.get('svix-timestamp'), given = headers.get('svix-signature');
  if (!id || !time || !given || !(Math.abs(now / 1000 - Number(time)) < 300)) return false;
  const key = await crypto.subtle.importKey('raw', unb64(secret.replace(/^whsec_/, '')), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const text = new TextEncoder().encode(`${id}.${time}.${body}`);
  for (const part of given.split(' ')) {
    const [version, sig] = part.split(',');
    try { if (version === 'v1' && sig && await crypto.subtle.verify('HMAC', key, unb64(sig), text)) return true; } catch { /* not base64: not ours */ }
  }
  return false;
}

const addressOf = (from) => (/<([^<>]+)>\s*$/.exec(from)?.[1] ?? from).trim();
const nameOf = (from) => from.replace(/<[^<>]*>\s*$/, '').replace(/["<>\r\n]/g, '').trim() || addressOf(from);

export async function inbound(request, env) {
  if (request.method !== 'POST') return new Response('Not found', { status: 404 });
  if (!env.RESEND_API_KEY || !env.RESEND_WEBHOOK_SECRET || !env.FORWARD_TO) return new Response('Not set up', { status: 503 });
  const body = await request.text();
  if (!await signed(request.headers, body, env.RESEND_WEBHOOK_SECRET)) return new Response('Bad signature', { status: 401 });
  const event = JSON.parse(body), mail = event.data;
  const to = [...(mail?.to ?? []), ...(mail?.cc ?? []), ...(mail?.received_for ?? [])].map((a) => addressOf(a).toLowerCase());
  // Only mail for help@, and never our own mail coming back round.
  if (event.type !== 'email.received' || !to.includes(HELP) || addressOf(mail.from).toLowerCase() === HELP) return new Response('Ignored');

  const api = async (path, init = {}) => {
    const r = await fetch(`https://api.resend.com${path}`, { ...init, headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json', 'user-agent': 'help-mail', ...init.headers } });
    if (!r.ok) throw new Error(`Resend ${path.split('/')[1]} answered ${r.status}`);
    return r.json();
  };
  // Any failure answers 500, and Resend calls again later.
  try {
    const full = await api(`/emails/receiving/${mail.email_id}?html_format=cid`), attachments = [], left = [];
    if (mail.attachments?.length) {
      let size = 0; const { data } = await api(`/emails/receiving/${mail.email_id}/attachments`);
      for (const a of data) {
        const bytes = new Uint8Array(await (await fetch(a.download_url)).arrayBuffer());
        if (size + bytes.length > 20e6) { left.push(a.filename); continue; }
        size += bytes.length; attachments.push({ filename: a.filename, content: b64(bytes), content_type: a.content_type, ...(a.content_id && { content_id: a.content_id.replace(/[<>]/g, '') }) });
      }
    }
    const note = left.length ? `\n\n[Too large to pass on, see Resend: ${left.join(', ')}]` : '';
    const sender = full.reply_to?.length ? full.reply_to : [addressOf(mail.from)];
    await api('/emails', { method: 'POST', headers: { 'idempotency-key': `help-${mail.email_id}` }, body: JSON.stringify({
      from: `"${nameOf(full.headers?.from || mail.from)} (Fussy Fern)" <${HELP}>`, to: [env.FORWARD_TO], reply_to: sender, subject: mail.subject || '(no subject)',
      text: `${full.text || (full.html ? 'This message has a formatted version only.' : '(empty message)')}${note}`, ...(full.html && { html: full.html + (note && `<p>${note.trim().replace(/[&<>]/g, '')}</p>`) }), ...(attachments.length && { attachments }),
    }) });
    return new Response('Passed on');
  } catch (e) { console.error(e.message); return new Response('Try again', { status: 500 }); }
}
