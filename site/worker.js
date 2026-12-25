// Hexalexagon's server: sign-in, one saved copy of progress per player, and word notes. Everything else on the site is a static file.
// Runs on Cloudflare Workers with a D1 database (DB); site/dev.js runs this same file locally. Set-up steps: site/README.md.
// Settings: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, PEPPER (keys the hashes), and for emailed links RESEND_KEY and MAIL_FROM.
const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;
const SESSION = 180 * DAY, LINK = 15 * MIN, MAX_SAVE = 256 * 1024, MAX_NOTES = 300;
const MAIL_PER_DAY = 90;   // Resend's free plan stops at 100 a day

const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = (n = 32) => b64u(crypto.getRandomValues(new Uint8Array(n)));
const sha = async (s) => b64u(await crypto.subtle.digest('SHA-256', enc.encode(s)));
async function keyed(env, s) {
  if (!env.PEPPER) throw new Error('PEPPER is not set');
  const k = await crypto.subtle.importKey('raw', enc.encode(env.PEPPER), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(s)));
}

/* ----- replies and cookies ----- */
const BASE = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin' };   // (no-referrer would blank the Origin header that route() checks)
const reply = (status, body = null, headers = {}) => new Response(body, { status, headers: { ...BASE, ...headers } });
const json = (status, o) => reply(status, JSON.stringify(o), { 'content-type': 'application/json' });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const page = (status, title, body) => reply(status, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>:root{color-scheme:light dark}body{font:17px/1.5 system-ui,sans-serif;max-width:30em;margin:15vh auto;padding:0 20px}button{font:600 17px system-ui;padding:12px 22px;border-radius:99px;border:1px solid;cursor:pointer}</style><h1>${esc(title)}</h1>${body}</html>`,
  { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" });
const HOME = '<p><a href="/">Back to the game</a></p>';
const cookies = (req) => Object.fromEntries((req.headers.get('cookie') || '').split(/;\s*/).filter(Boolean).map((c) => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)]; }));
const names = (url) => (url.protocol === 'https:' ? { ses: '__Host-hx', go: '__Host-hxgo', sec: '; Secure' } : { ses: 'hx', go: 'hxgo', sec: '' });
const cookie = (name, value, age, sec, open) => `${name}=${value}; Path=/; Max-Age=${age}; SameSite=Lax${open ? '' : '; HttpOnly'}${sec}`;
// hxin only tells the page that asking the server who is signed in is worth a request. It proves nothing
function setSession(res, url, token) {
  const n = names(url), age = token ? SESSION / 1000 : 0;
  res.headers.append('set-cookie', cookie(n.ses, token || '', age, n.sec)); res.headers.append('set-cookie', cookie('hxin', token ? '1' : '', age, n.sec, true)); return res;
}
const go = (to) => reply(303, null, { location: to });

/* ----- who is this ----- */
async function session(req, env, url) {
  const token = cookies(req)[names(url).ses]; if (!token) return null;
  const hash = await sha(token), row = await env.DB.prepare('SELECT user_id, exp FROM sessions WHERE hash = ? AND exp > ?').bind(hash, Date.now()).first();
  return row ? { uid: row.user_id, exp: row.exp, hash, token } : null;
}
async function signIn(env, url, uid) {
  const token = random(); await env.DB.prepare('INSERT INTO sessions (hash, user_id, exp) VALUES (?, ?, ?)').bind(await sha(token), uid, Date.now() + SESSION).run();
  return setSession(go('/'), url, token);
}
// find the player, or make one. emailKey is only passed when this person has just been shown to own the address
async function player(env, sub, emailKey) {
  const by = (col, v) => env.DB.prepare(`SELECT id, google_sub FROM users WHERE ${col} = ?`).bind(v).first();
  for (let tries = 0; tries < 3; tries++) {
    if (sub) { const u = await by('google_sub', sub); if (u) return u.id; }
    let u = emailKey ? await by('email_key', emailKey) : null;
    if (u && !sub) return u.id;
    if (u && !u.google_sub) { const r = await env.DB.prepare('UPDATE users SET google_sub = ? WHERE id = ? AND google_sub IS NULL').bind(sub, u.id).run(); if (r.meta.changes) return u.id; continue; }
    // the address already belongs to another Google account's player (a recycled work address, say): keep them apart
    const id = random(16), r = await env.DB.prepare('INSERT INTO users (id, google_sub, email_key, made) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING').bind(id, sub || null, u ? null : emailKey || null, Date.now()).run();
    if (r.meta.changes) return id;   // otherwise the same person signed in twice at once: look again
  }
  throw new Error('could not settle on a player');
}
const emailKey = (env, email) => keyed(env, 'email|' + email.trim().toLowerCase());

/* ----- limits ----- */
async function allowed(env, what, who, max, span) {
  const k = await keyed(env, 'hit|' + what + '|' + who), now = Date.now();
  const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM hits WHERE k = ? AND t > ?').bind(k, now - span).first();
  if (r.n >= max) return false;
  await env.DB.prepare('INSERT INTO hits (k, t) VALUES (?, ?)').bind(k, now).run(); return true;
}
const ip = (req) => req.headers.get('cf-connecting-ip') || 'unknown';

/* ----- Google ----- */
async function googleStart(req, env, url) {
  if (!env.GOOGLE_CLIENT_ID) return page(503, 'Google sign-in isn’t set up yet', HOME);
  const state = random(), nonce = random(), verifier = random(), n = names(url);
  const to = new URL(env.GOOGLE_AUTH_URL || 'https://accounts.google.com/o/oauth2/v2/auth');
  for (const [k, v] of Object.entries({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: url.origin + '/auth/google/back', response_type: 'code', scope: 'openid email', state, nonce, code_challenge: await sha(verifier), code_challenge_method: 'S256', prompt: 'select_account' })) to.searchParams.set(k, v);
  const res = go(to.href); res.headers.append('set-cookie', cookie(n.go, [state, nonce, verifier].join('.'), 600, n.sec)); return res;
}
async function googleBack(req, env, url) {
  const n = names(url), [state, nonce, verifier] = (cookies(req)[n.go] || '').split('.'), q = url.searchParams;
  const done = (res) => { res.headers.append('set-cookie', cookie(n.go, '', 0, n.sec)); return res; };
  if (q.get('error')) return done(go('/'));   // the player pressed Cancel
  if (!state || q.get('state') !== state || !q.get('code')) return done(page(400, 'That sign-in didn’t finish', '<p>It may have taken too long, or started in another browser. Nothing was changed.</p>' + HOME));
  const r = await fetch(env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code: q.get('code'), client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: url.origin + '/auth/google/back', grant_type: 'authorization_code', code_verifier: verifier }).toString() });
  let c = null;
  // the token comes straight from Google over HTTPS, so its signature needn't be checked again; who it is for, and when, does
  try { if (r.ok) c = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob((await r.json()).id_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), (x) => x.charCodeAt(0)))); } catch (e) { /* c stays null */ }
  const good = c && /^(https:\/\/)?accounts\.google\.com$/.test(c.iss) && c.aud === env.GOOGLE_CLIENT_ID && c.exp * 1000 > Date.now() && c.nonce === nonce && typeof c.sub === 'string' && c.sub;
  if (!good) return done(page(502, 'Google sign-in didn’t work', '<p>Nothing was changed. Please try again.</p>' + HOME));
  // Google only vouches for who holds an address now if it runs the mailbox: Gmail, or a Workspace domain (hd)
  const own = c.email_verified === true && typeof c.email === 'string' && (/@gmail\.com$/i.test(c.email) || !!c.hd);
  return done(await signIn(env, url, await player(env, c.sub, own ? await emailKey(env, c.email) : null)));
}

/* ----- emailed links ----- */
async function mail(env, to, link) {
  const text = `Tap to sign in to Hexalexagon:\n\n${link}\n\nIt works once, for 15 minutes. If you didn't ask for it, you can ignore this email.`;
  if (env.SEND_MAIL) return env.SEND_MAIL(to, text);   // local testing only: a function can't be set on Cloudflare
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + env.RESEND_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject: 'Your Hexalexagon sign-in link', text }) });
  if (!r.ok) throw new Error('mail ' + r.status);
}
async function emailStart(req, env, url) {
  if (!env.SEND_MAIL && !(env.RESEND_KEY && env.MAIL_FROM)) return json(503, { error: 'off' });
  const { email } = await body(req, 1000);
  if (typeof email !== 'string' || email.length > 254 || !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(email.trim())) return json(400, { error: 'email' });
  const key = await emailKey(env, email);
  if (!(await allowed(env, 'mail-ip', ip(req), 10, HOUR)) || !(await allowed(env, 'mail-to', key, 3, 15 * MIN)) || !(await allowed(env, 'mail-all', '', MAIL_PER_DAY, DAY))) return json(429, { error: 'slow' });
  const token = random(); await env.DB.prepare('INSERT INTO links (hash, email_key, exp) VALUES (?, ?, ?)').bind(await sha(token), key, Date.now() + LINK).run();
  await mail(env, email.trim(), url.origin + '/auth/email?t=' + token); return json(200, { ok: true });
}
// opening the link only shows a button, because mail scanners open links too and would use it up
const emailOpen = (url) => page(200, 'Sign in to Hexalexagon', `<form method="post" action="/auth/email/use"><input type="hidden" name="t" value="${esc(url.searchParams.get('t') || '')}"><button>Sign in on this device</button></form>`);
async function emailUse(req, env, url) {
  const t = new URLSearchParams(await text(req, 1000)).get('t') || '';
  const row = await env.DB.prepare('DELETE FROM links WHERE hash = ? AND exp > ? RETURNING email_key').bind(await sha(t), Date.now()).first();
  if (!row) return page(400, 'This link has been used or has run out', '<p>Ask for a new one from the game.</p>' + HOME);
  return signIn(env, url, await player(env, null, row.email_key));
}

/* ----- progress ----- */
class Stop extends Error { constructor(status, error) { super(error); this.status = status; } }
async function text(req, max) {
  if (+req.headers.get('content-length') > max) throw new Stop(413, 'big');
  const buf = await req.arrayBuffer(); if (buf.byteLength > max) throw new Stop(413, 'big'); return new TextDecoder().decode(buf);
}
async function body(req, max) { let o; try { o = JSON.parse(await text(req, max)); } catch (e) { if (e instanceof Stop) throw e; } if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Stop(400, 'json'); return o; }
async function readSave(env, uid) {
  const r = await env.DB.prepare('SELECT v, data FROM saves WHERE user_id = ?').bind(uid).first();
  return r ? reply(200, r.data, { 'content-type': 'application/json', 'x-save-version': String(r.v) }) : reply(204, null, { 'x-save-version': '0' });
}
// x-save-version says which copy this one was merged from. If a newer one has arrived since, nothing is written and the page merges again
async function writeSave(req, env, uid) {
  const v = req.headers.get('x-save-version'); if (!/^\d{1,12}$/.test(v || '')) throw new Stop(400, 'version');
  const data = JSON.stringify(await body(req, MAX_SAVE)), now = Date.now();
  const r = v === '0' ? await env.DB.prepare('INSERT INTO saves (user_id, v, data, t) VALUES (?, 1, ?, ?) ON CONFLICT DO NOTHING').bind(uid, data, now).run()
    : await env.DB.prepare('UPDATE saves SET v = v + 1, data = ?, t = ? WHERE user_id = ? AND v = ?').bind(data, now, uid, +v).run();
  return r.meta.changes ? reply(204, null, { 'x-save-version': String(+v + 1) }) : json(409, { error: 'conflict' });
}

/* ----- word notes ----- */
async function note(req, env, s) {
  const { field, w } = await body(req, 1000);
  if (!/^(words|report)$/.test(field) || typeof w !== 'string' || !/^[a-z]{4,9}$/.test(w)) throw new Stop(400, 'word');
  if (s) {
    const have = await env.DB.prepare('SELECT COUNT(*) AS n FROM notes WHERE user_id = ? AND field = ?').bind(s.uid, field).first();
    if (have.n >= MAX_NOTES) return json(200, { full: true });
  }
  if (!(await allowed(env, 'note', s ? s.uid : ip(req), 60, HOUR))) return json(429, { error: 'slow' });
  await env.DB.prepare('INSERT INTO notes (field, w, who, user_id, n, t) VALUES (?, ?, ?, ?, 1, ?) ON CONFLICT DO UPDATE SET n = n + (excluded.who = \'\'), t = excluded.t').bind(field, w, s ? s.uid : '', s ? s.uid : null, Date.now()).run();
  return json(200, { ok: true });
}

async function route(req, env, url) {
  const at = req.method + ' ' + url.pathname;
  // only our own pages may change anything. (The cookies are SameSite=Lax as well)
  if (req.method !== 'GET' && req.headers.get('origin') !== url.origin) return json(403, { error: 'origin' });
  if (at === 'GET /auth/google') return googleStart(req, env, url);
  if (at === 'GET /auth/google/back') return googleBack(req, env, url);
  if (at === 'POST /auth/email') return emailStart(req, env, url);
  if (at === 'GET /auth/email') return emailOpen(url);
  if (at === 'POST /auth/email/use') return emailUse(req, env, url);
  if (!/^\/(api|auth)\//.test(url.pathname)) return reply(404, 'Not found');
  const s = await session(req, env, url);
  if (at === 'POST /api/note') return note(req, env, s);
  if (at === 'POST /auth/out') { if (s) await env.DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(s.hash).run(); return setSession(json(200, { ok: true }), url, null); }
  if (!s) return setSession(json(401, { error: 'signed_out' }), url, null);
  if (at === 'GET /api/me') {
    const res = json(200, { id: s.uid });
    if (s.exp - Date.now() < SESSION - 7 * DAY) { await env.DB.prepare('UPDATE sessions SET exp = ? WHERE hash = ?').bind(Date.now() + SESSION, s.hash).run(); setSession(res, url, s.token); }   // still playing: stay signed in
    return res;
  }
  // the page names the player it thinks it is saving for, in case another tab has since signed in as someone else
  if (/^\/api\/(save|account)\//.test(url.pathname) && url.pathname.split('/')[3] !== s.uid) return json(401, { error: 'signed_out' });
  if (at === 'GET /api/save/' + s.uid) return readSave(env, s.uid);
  if (at === 'PUT /api/save/' + s.uid) return writeSave(req, env, s.uid);
  if (at === 'DELETE /api/account/' + s.uid) { await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(s.uid).run(); return setSession(json(200, { ok: true }), url, null); }   // saves, sessions and notes go with it
  return reply(404, 'Not found');
}

export default {
  async fetch(req, env) {
    try { return await route(req, env, new URL(req.url)); } catch (e) {
      if (e instanceof Stop) return json(e.status, { error: e.message });
      console.error(e && e.message); return json(503, { error: 'unavailable' });
    }
  },
  // once a day: clear out what has expired
  async scheduled(ev, env) {
    const now = Date.now();
    await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE exp < ?').bind(now), env.DB.prepare('DELETE FROM links WHERE exp < ?').bind(now), env.DB.prepare('DELETE FROM hits WHERE t < ?').bind(now - DAY)]);
  },
};
