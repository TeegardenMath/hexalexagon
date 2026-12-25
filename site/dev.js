#!/usr/bin/env node
// The whole site on this computer, with a pretend Google and a pretend mailbox. Nothing leaves the machine.
//   node site/dev.js [port] [--keep] [--email]     --keep: keep the database between runs (site/.dev.db); --email: also offer emailed links
// Two devices: open http://localhost:8787 and http://127.0.0.1:8787, which browsers treat as strangers to each other.
const http = require('http'), fs = require('fs'), path = require('path');
const { build, HEADERS } = require('./build'), { database, worker } = require('./local');
const PORT = +(process.argv.slice(2).find((a) => /^\d+$/.test(a)) || 8787), TYPES = { html: 'text/html; charset=utf-8', json: 'application/json', webp: 'image/webp' };
(async () => {
  const OUT = build({ email: process.argv.includes('--email') }), DB = database(process.argv.includes('--keep') ? path.join(__dirname, '.dev.db') : ':memory:'); await DB.ready;
  const W = await worker(), codes = new Map(), at = `http://127.0.0.1:${PORT}`;
  const env = { DB, PEPPER: 'local-testing-only', GOOGLE_CLIENT_ID: 'local-client', GOOGLE_CLIENT_SECRET: 'local-secret', GOOGLE_AUTH_URL: at + '/dev/google', GOOGLE_TOKEN_URL: at + '/dev/token',
    SEND_MAIL: async (to, text) => { console.log(`\n--- email to ${to} ---\n${text}\n---`); } };
  const read = async (req) => { const l = []; for await (const c of req) l.push(c); return Buffer.concat(l); };
  http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://' + req.headers.host), body = await read(req);
    if (url.pathname === '/dev/google') {   // pretend Google: pick who to be
      const q = url.searchParams, who = q.get('who');
      if (who) { const code = 'c' + Math.random(); codes.set(code, { iss: 'https://accounts.google.com', aud: q.get('client_id'), sub: 'google-' + who, email: who + '@gmail.com', email_verified: true, nonce: q.get('nonce'), exp: Date.now() / 1000 + 600 }); res.writeHead(303, { location: q.get('redirect_uri') + '?' + new URLSearchParams({ state: q.get('state'), code }) }); return res.end(); }
      res.writeHead(200, { 'content-type': TYPES.html }); return res.end('<h1>Pretend Google</h1>' + ['alex', 'blair'].map((w) => `<p><a href="${url.pathname + url.search}&who=${w}">Continue as ${w}</a></p>`).join(''));
    }
    if (url.pathname === '/dev/token') { const q = new URLSearchParams(body.toString()), c = codes.get(q.get('code')); codes.delete(q.get('code')); res.writeHead(c ? 200 : 400, { 'content-type': TYPES.json }); return res.end(JSON.stringify(c ? { id_token: ['', Buffer.from(JSON.stringify(c)).toString('base64url'), ''].join('.') } : { error: 'invalid_grant' })); }
    if (!/^\/(api|auth)\//.test(url.pathname)) {
      const name = url.pathname === '/' ? '/index.html' : /\.\w+$/.test(url.pathname) ? url.pathname : url.pathname + '.html', file = path.join(OUT, path.normalize(decodeURIComponent(name)));
      if (file.startsWith(OUT + path.sep) && !file.endsWith('_headers') && fs.existsSync(file)) { res.writeHead(200, { ...HEADERS, 'content-type': TYPES[file.split('.').pop()] || 'application/octet-stream' }); return res.end(fs.readFileSync(file)); }
    }
    const r = await W.fetch(new Request(url, { method: req.method, headers: req.headers, body: /^(GET|HEAD)$/.test(req.method) ? undefined : body }), env);
    const h = {}; r.headers.forEach((v, k) => { if (k !== 'set-cookie') h[k] = v; }); const sc = r.headers.getSetCookie(); if (sc.length) h['set-cookie'] = sc;
    res.writeHead(r.status, h); res.end(Buffer.from(await r.arrayBuffer()));
  }).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}  and  ${at}`));
})();
