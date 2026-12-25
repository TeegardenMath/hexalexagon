#!/usr/bin/env node
// Plays several devices against a pretend Claude account, and against the game's own site (the real site/worker.js with a real
// SQL database), and checks that no progress is lost or invented when they sync.
// It runs the real achievement code from hexalexagon.html on a pretend clock, so a "ten minute" wait takes no time.
//   node tools/synctest.js [path/to/another.html] [--only=site|claude]      exits 1 if any check fails. Run it after touching saving, merging or syncing.
const { load, codes, HTML } = require('./lib/game');
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7), FILE = process.argv.slice(2).find((a) => !a.startsWith('--')) || HTML;
const G = load(FILE), VALIDSET = new Set(G.dv(2).D.words), CELLS = G.cells(), html = G.html;
const PUZ = codes(6, 5, 4242).map((s) => G.gen(s));
let ae = html.slice(html.indexOf('/* ---------- achievements'), html.indexOf('\nboot();'));
ae = ae.slice(0, ae.indexOf('\napplyLook();'));
ae = html.slice(html.indexOf('const RAMP = '), html.indexOf('const fontsAsked')) + '\nlet hexPts=()=>"";\n' + ae;
ae = html.slice(html.indexOf('/* ---------- modes:'), html.indexOf('/* ---------- board ----------')) + '\n' + ae;

const clone = (o) => JSON.parse(JSON.stringify(o));
const freeze = (o) => { if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
const CK = { t: Date.parse('2026-12-07T10:00:00') };
let timers = [], tid = 0;
let busy = 0;   // requests to the site's server run in real time, so the pretend clock waits for them
const settle = async () => { for (let i = 0; i < 8; i++) { await new Promise((r) => setImmediate(r)); if (busy) i = -1; } };
async function wait(ms) {
  const end = CK.t + ms; await settle();
  for (;;) { timers.sort((a, b) => a.at - b.at || a.id - b.id); const n = timers[0]; if (!n || n.at > end) break; timers.shift(); CK.t = Math.max(CK.t, n.at); n.fn(); await settle(); }
  CK.t = end; await settle();
}
// the account's store, with the platform's own rules: frozen reads, whole-document writes, 256 KiB, no writes for view-only visitors
class Cloud {
  constructor() { this.docs = {}; this.fail = null; this.writes = 0; this.viewOnly = false; }
  db() { const c = this; return { doc: (p) => ({
    async get() { if (c.fail) throw { code: c.fail }; const d = c.viewOnly ? undefined : c.docs[p]; return { exists: !!d, data: () => (d ? freeze(clone(d)) : undefined) }; },
    async set(v) { if (c.fail) throw { code: c.fail }; if (c.viewOnly || Buffer.byteLength(JSON.stringify(v)) > 262144) throw { code: 'invalid_argument' }; c.writes++; c.docs[p] = clone(v); } }) }; }
  of(uid) { return this.docs['data/users/' + uid + '/hexalexagon']; }
}
const CODE = `const SITE = window.HEX_SITE || null;
let found=new Set(), bonusFound=[], order=[], P=null, hints=0, elapsed=0, solved=false, pz=null, loadedAt=0;
const CELLS=GC, CLASSIC_CELLS=GC, LAYOUT='classic', layoutOf=()=>'classic', NC=19, NBR=[], EDGES=[], EID=GC.map(()=>GC.map(()=>-1)), SQ3=Math.sqrt(3), $=(id)=>document.getElementById(id), fmt=(s)=>String(s), say=()=>{}, request=()=>{}, newPuzzle=()=>{}, closeStyle=()=>{}, stOpen=false, requestAnimationFrame=()=>{}, setInterval=()=>0, BroadcastChannel=undefined, matchMedia=undefined;
let syncState='', bring=null, bringOld=false, viaOld=false; const NEW_SITE='', TAKE=false, SHARE_BASE='';
${html.slice(html.indexOf('/* ---------- where progress and word notes are kept'), html.indexOf('/* ---------- end of where progress is kept'))}
for(let a=0;a<GC.length;a++)for(let b=a+1;b<GC.length;b++){const dq=GC[a][0]-GC[b][0],dr=GC[a][1]-GC[b][1];if(Math.max(Math.abs(dq),Math.abs(dr),Math.abs(dq+dr))===1){EID[a][b]=EID[b][a]=EDGES.length;EDGES.push([a,b]);}}
${ae}
function applyLook(){} function renderStyle(){} function checkStyleUnlocks(){}
${html.match(/^function saveLook\(\).*$/m)[0]}
${html.match(/^function syncLook\(\).*$/m)[0]}
return { AE, STORE, get state(){return syncState;}, get look(){return look;}, wear(k,v){ look=Object.assign({},look,{[k]:v}); saveLook(); },
 play(p,o={}){ P=p; found=new Set(); bonusFound=[]; order=[]; hints=0; elapsed=0; solved=false; pz={opened:Date.now(),miss:0,missRun:0,run:0,chain:0,m:[],lastT:0,earned:[],legacy:false,tt:[],rules:[]};
  AE.ev({type:'load',resumed:false,wasSolved:false}); if(o.skip){ AE.ev({type:'reroll',dt:3000,fresh:true,solved:false,el:0,left:p.targets.length,n:0,since:1e9}); return; }
  if(o.hints){ hints=o.hints; AE.ev({type:'hint',full:false,left:9,w:p.targets[0].w,n:1}); }
  for(const t of p.targets){ elapsed+=o.pace||9; found.add(t.w); order.push(t.w); solved=found.size===p.targets.length; pz.tt.push(Date.now()); AE.ev({type:'word',w:t.w,tgt:true,path:t.path,cleared:0,gap:9,m:'tap'}); if(solved) AE.ev({type:'solve'}); } } };`;
function device(o = {}) {   // o: { cloud, uid, disk, skew, use(name) }, or { site, jar } for the game's own site
  const disk = o.disk || {}, els = {}, on = {}, skew = o.skew || 0;
  const el = () => ({ style: { setProperty() {}, removeProperty() {} }, dataset: {}, classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, append() {}, prepend() {}, replaceChildren() {}, setAttribute() {}, removeAttribute() {}, getAttribute: () => null, addEventListener(t, f) { (this.h = this.h || {})[t] = f; }, focus() {}, remove() {}, getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0 }), scrollIntoView() {}, querySelector: () => null, querySelectorAll: () => [], closest: () => null, hidden: true, textContent: '', innerHTML: '', value: '' });
  const listen = (t, f) => { (on[t] = on[t] || []).push(f); };
  const document = { get cookie() { return Object.entries(o.jar || {}).map(([k, v]) => k + '=' + v).join('; '); }, visibilityState: 'visible', hidden: false, getElementById: (id) => els[id] || (els[id] = el()), createElement: el, createElementNS: el, addEventListener: listen, querySelector: () => null, querySelectorAll: () => [], body: el(), documentElement: el() };
  let dead = false;
  const D = class extends Date { constructor(...a) { super(...(a.length ? a : [CK.t + skew])); } static now() { return CK.t + skew; } };
  const store = { get: (k) => (disk[k] ? JSON.parse(disk[k]) : null), set: (k, v) => { if (o.noDisk || dead) return false; disk[k] = JSON.stringify(v); return true; }, del: (k) => { delete disk[k]; } };
  const cuse = o.use || (async (n) => (!o.cloud ? null : n === 'db' ? o.cloud.db() : { id: async () => o.uid || null }));
  const st = (f, ms) => { const id = ++tid; timers.push({ id, at: CK.t + (ms || 0), fn: () => { if (!dead) f(); } }); return id; };
  const ct = (id) => { timers = timers.filter((t) => t.id !== id); };
  const emit = (t, e) => { for (const f of on[t] || []) f(e || {}); };
  const g = new Function('VALID', 'store', 'GC', 'document', 'window', 'cuse', 'setTimeout', 'clearTimeout', 'Date', 'location', 'fetch', CODE)(VALIDSET, store, CELLS, document, { addEventListener: listen, reload() {}, HEX_SITE: o.site && { email: true } }, cuse, st, ct, D, { reload() { dead = true; }, hash: '', pathname: '/' }, o.site ? (p, i) => o.site.fetch(p, i, o.jar) : undefined);
  Object.defineProperty(g, 'A', { get: () => g.AE._A() });
  return Object.assign(g, { disk, els, emit, cnt: (k) => { const A = g.AE._A(); const r = A.x['r:' + k]; return r === undefined ? A.c[k] || 0 : r; }, errs: () => g.AE._errs.filter((e) => e[0] !== 'duplicate'),
    hide() { document.visibilityState = 'hidden'; document.hidden = true; emit('visibilitychange'); }, show() { document.visibilityState = 'visible'; document.hidden = false; emit('visibilitychange'); },
    kill() { dead = true; }, close() { this.hide(); emit('pagehide'); dead = true; }, sum() { g.AE.open(); return els.achSum.textContent; }, click(id) { const e = els[id]; const f = (e.h && e.h.click) || e.onclick; return f && f({}); } });
}
const tests = [];
const test = (name, f) => tests.push([name, f]);
const is = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`); };
const ok = (what, v) => { if (!v) throw new Error(what); };
// the game's own site: the real server, a real database, and a cookie jar per device
class Site {
  constructor() { this.fail = null; this.writes = 0; this.requests = 0; this.before = null; }
  async open() { const L = require('../site/local'); this.DB = L.database(); await this.DB.ready; this.W = await L.worker(); this.mails = []; this.env = { DB: this.DB, PEPPER: 'test', GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 's', SEND_MAIL: async (to, text) => { this.mails.push(text.match(/https:\S+/)[0]); } }; return this; }
  async fetch(p, i = {}, jar = {}) {
    busy++; try {
      if (this.fail) throw new TypeError('network'); this.requests++;
      if (this.before) { const f = this.before; if (await f(p, i)) this.before = null; }
      const h = new Headers(i.headers); h.set('cookie', Object.entries(jar).map(([k, v]) => k + '=' + v).join('; ')); if (!h.has('origin') && i.method && i.method !== 'GET') h.set('origin', 'https://hex.test');
      const url = new URL(p, 'https://hex.test/'); if (url.pathname === '/live-words.json') return Response.json({ add: 'zzzz' });
      const r = await this.W.fetch(new Request(url, { method: i.method, headers: h, body: i.body }), this.env); if (i.method === 'PUT' && r.ok) this.writes++;
      for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); if (v) jar[k] = v; else delete jar[k]; } return r;
    } finally { busy--; }
  }
  // sign in through the server's own Google steps, with Google's reply made up here
  async google(jar, claims) {
    const to = new URL((await this.fetch('/auth/google', {}, jar)).headers.get('location')), real = globalThis.fetch;
    globalThis.fetch = async () => Response.json({ id_token: '.' + Buffer.from(JSON.stringify({ iss: 'https://accounts.google.com', aud: 'cid', exp: Date.now() / 1000 + 600, nonce: to.searchParams.get('nonce'), ...claims })).toString('base64url') + '.' });
    try { return await this.fetch('/auth/google/back?code=x&state=' + (claims.state || to.searchParams.get('state')), {}, jar); } finally { globalThis.fetch = real; }
  }
  async jar(who) { const j = {}; await this.google(j, { sub: who }); return j; }
  async rows(sql, ...a) { return (await this.DB.prepare(sql).bind(...a).all()).results; }
  async save() { const [r] = await this.rows('SELECT data FROM saves'); return r && JSON.parse(r.data); }
}
module.exports = { Site, device, Cloud, wait, clone, CK, PUZ };

const MIN = 60e3, HR = 3600e3, DAY = 864e5;
test('second device, same day: solving after a pull records everything', async () => {
  const c = new Cloud(), a = device({ cloud: c, uid: 'u' }); await wait(5e3); a.play(PUZ[0]); await wait(MIN);
  const b = device({ cloud: c, uid: 'u' }); await wait(5e3); b.play(PUZ[1]); await wait(MIN);
  is('errors', b.errs(), []); is('clean solves', b.cnt('clean'), 2); is('clean run', b.cnt('cleanRun'), 2); is('solve minutes kept', b.A.x.solveMin['2026-12-07'].length, 2);
});
test('a broken run stays broken after syncing with an old copy', async () => {
  const c = new Cloud(), a = device({ cloud: c, uid: 'u' }); await wait(5e3); for (let i = 0; i < 3; i++) a.play(PUZ[i]); await wait(MIN);
  const old = clone(c.of('u')), disk = a.disk; a.play(PUZ[3], { hints: 1 }); is('reset locally', a.cnt('cleanRun'), 0); a.kill();
  c.docs['data/users/u/hexalexagon'] = old; const a2 = device({ cloud: c, uid: 'u', disk }); await wait(MIN);
  is('clean run', a2.cnt('cleanRun'), 0); is('best run kept', a2.cnt('cleanBest'), 3);
});
test('two devices open at once: both keep both sets of progress, with no reload', async () => {
  const c = new Cloud(), a = device({ cloud: c, uid: 'u' }), b = device({ cloud: c, uid: 'u' }); await wait(5e3);
  b.play(PUZ[1]); await wait(MIN); const nb = Object.keys(b.A.un); a.play(PUZ[0]); await wait(MIN);
  const un = c.of('u').un; ok('B’s achievements survived A’s write', nb.every((k) => un[k])); ok('A has B’s too', nb.every((k) => a.A.un[k]));
  is('distinct words in the account', PUZ[1].targets.every((t) => t.w in c.of('u').wm), true); b.hide(); await wait(MIN); b.show(); await wait(MIN); ok('B has A’s after coming back', Object.keys(a.A.un).every((k) => b.A.un[k]));
});
test('a slow or missing first answer is retried', async () => {
  const c = new Cloud(); c.fail = 'unavailable'; const a = device({ cloud: c, uid: 'u' }); await wait(5e3); a.play(PUZ[0]); await wait(MIN);
  ok('says it is trying again: ' + a.sum(), /trying again/.test(a.sum())); c.fail = null; await wait(10 * MIN);
  ok('synced after recovery: ' + a.sum(), /synced to your Claude account/.test(a.sum())); ok('saved', c.of('u') && c.of('u').c.solves === 1);
});
for (const code of ['resource_exhausted', 'something_new']) test('one ' + code + ' error does not end syncing', async () => {
  const c = new Cloud(), a = device({ cloud: c, uid: 'u' }); await wait(5e3); c.fail = code; a.play(PUZ[0]); await wait(30e3); c.fail = null; await wait(10 * MIN); is('solves in the account', (c.of('u').c || {}).solves, 1);
});
test('leaving within two seconds of an unlock still saves it', async () => {
  const c = new Cloud(), a = device({ cloud: c, uid: 'u' }); await wait(5e3); a.play(PUZ[0]); await wait(500); a.hide(); await wait(0); a.kill(); is('solves in the account', (c.of('u').c || {}).solves, 1);
});
test('best time and look: solving on one device does not undo the other', async () => {
  const c = new Cloud(), a = device({ cloud: c, uid: 'u' }), b = device({ cloud: c, uid: 'u' }); await wait(5e3);
  a.play(PUZ[0], { pace: 2 }); const best = a.A.x.best; a.wear('trail', 'ink'); await wait(MIN); b.play(PUZ[1], { pace: 30 }); await wait(MIN); a.hide(); a.show(); await wait(MIN);
  is('best time in the account', c.of('u').x.best, best); is('look in the account', c.of('u').x.look.trail, 'ink'); is('look on A', a.look.trail, 'ink');
});
test('a look changed elsewhere never changes the board mid-puzzle', async () => {
  const c = new Cloud(), a = device({ cloud: c, uid: 'u' }), b = device({ cloud: c, uid: 'u' }); await wait(5e3); const was = a.look.trail;
  b.wear('trail', 'ink'); await wait(MIN); a.play(PUZ[0]); await wait(MIN); is('A while playing', a.look.trail, was); a.hide(); await wait(MIN); a.show(); await wait(MIN); is('A after coming back', a.look.trail, 'ink');
});
test('a clock set years ahead does not win every tie from then on', async () => {
  const c = new Cloud(), bad = device({ cloud: c, uid: 'u', skew: 900 * DAY }); await wait(5e3); bad.wear('trail', 'ink'); await wait(MIN); bad.kill();
  const a = device({ cloud: c, uid: 'u' }); await wait(5e3); a.wear('trail', 'comet'); await wait(MIN); const b = device({ cloud: c, uid: 'u' }); await wait(MIN); is('look in the account', b.A.x.look.trail, 'comet');
});
test('another account on the same browser: nothing mixes until the player says so', async () => {
  const c = new Cloud(), a = device({ cloud: c, uid: 'u1' }); await wait(5e3); a.play(PUZ[0]); await wait(MIN); a.close();
  let b = device({ cloud: c, uid: 'u2', disk: a.disk }); await wait(MIN); b.play(PUZ[1]); await wait(10 * MIN); is('second account untouched', c.of('u2'), undefined); is('state', b.state, 'ask');
  b.click('xSwitch'); b = device({ cloud: c, uid: 'u2', disk: a.disk }); await wait(MIN); is('starts from the second account’s own (empty) progress', Object.keys(b.A.un).length, 0); b.play(PUZ[2]); await wait(MIN); is('second account', c.of('u2').c.solves, 1); is('first account', c.of('u1').c.solves, 1); b.close();
  let d = device({ cloud: c, uid: 'u1', disk: a.disk }); await wait(MIN); d.click('xSwitch'); d = device({ cloud: c, uid: 'u1', disk: a.disk }); await wait(MIN); is('first account gets everything back, unsynced solve included', d.A.c.solves, 2); is('second account still its own', c.of('u2').c.solves, 1);
});
test('another account: combining on request', async () => {
  const c = new Cloud(), a = device({ cloud: c, uid: 'u1' }); await wait(5e3); a.play(PUZ[0]); await wait(MIN); a.close();
  const b = device({ cloud: c, uid: 'u2', disk: a.disk }); await wait(MIN); b.click('xJoin'); await wait(MIN); is('second account', c.of('u2').c.solves, 1); is('state', b.state, 'cloud');
});
test('damaged account data: bad entries are dropped, good ones kept', async () => {
  const c = new Cloud(), a = device({ cloud: c, uid: 'u' }); await wait(5e3); a.play(PUZ[0]); await wait(MIN); const n = Object.keys(a.A.un).length, d = c.of('u');
  d.c.words = 'lots'; d.s.days = 7; d.x.recent = { no: 1 }; d.x.look = 5; d.un.zzz = 'yesterday'; const b = device({ cloud: c, uid: 'u' }); await wait(5e3); b.play(PUZ[1]); await wait(MIN);
  is('errors', b.errs(), []); ok('kept the good ones', Object.keys(b.A.un).length >= n); is('number', typeof b.A.c.words, 'number'); is('state', b.state, 'cloud');
});
test('unreadable account data: left alone, this device keeps its own, and says so', async () => {
  const c = new Cloud(); c.docs['data/users/u/hexalexagon'] = { un: 'oops', c: [], x: 3 }; const a = device({ cloud: c, uid: 'u' }); await wait(5e3); a.play(PUZ[0]); await wait(10 * MIN);
  is('account untouched', c.of('u').un, 'oops'); is('local solves', a.A.c.solves, 1); ok('says so: ' + a.sum(), !/synced to/.test(a.sum()));
});
test('visitor who may not save: told the truth, and no endless retrying', async () => {
  const c = new Cloud(); c.viewOnly = true; const a = device({ cloud: c, uid: 'g' }); await wait(5e3); a.play(PUZ[0]); await wait(HR); ok('not "synced", not "sign in": ' + a.sum(), !/synced to|sign in/.test(a.sum())); is('local solves', a.A.c.solves, 1);
});
test('a save over the size limit says so and stays local', async () => {
  const c = new Cloud(), a = device({ cloud: c, uid: 'u' }); await wait(5e3); a.A.s.pad = Array.from({ length: 20000 }, (_, i) => 'padding-word-' + i); a.play(PUZ[0]); await wait(MIN); ok('says so: ' + a.sum(), /too big/.test(a.sum())); is('local solves', a.A.c.solves, 1);
});
test('no account: no advice to sign in for someone who may already be', async () => { const a = device({}); await wait(MIN); ok(a.sum(), /saved in this browser/.test(a.sum()) && !/sign in/.test(a.sum())); });
test('storage blocked and no account: warned that progress will not be kept', async () => { const a = device({ noDisk: true }); await wait(5e3); a.play(PUZ[0]); await wait(MIN); ok(a.sum(), /won’t be kept/.test(a.sum())); });
test('two tabs: neither overwrites the other', async () => {
  const disk = {}, a = device({ disk }), b = device({ disk }); await wait(5e3); a.play(PUZ[0]); b.emit('storage', { key: 'hexlex:ach', newValue: disk['hexlex:ach'] }); b.play(PUZ[1]); is('solves on disk', JSON.parse(disk['hexlex:ach']).c.solves, 2);
});
test('merging is stable: same result either way round, and repeating it changes nothing', async () => {
  const c = new Cloud(), a = device({ cloud: c, uid: 'u' }), b = device({ cloud: c, uid: 'u' }); await wait(5e3); a.play(PUZ[0]); a.play(PUZ[2], { skip: true }); a.wear('trail', 'ink'); await wait(3e3); b.play(PUZ[1], { hints: 2 }); await wait(MIN);
  for (let i = 0; i < 3; i++) for (const d of [a, b]) { d.hide(); await wait(MIN); d.show(); await wait(MIN); }
  const norm = (A) => { const s = clone(A); for (const k in s.s) s.s[k].sort(); const o = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, o(v[k])])) : v); return o(s); };
  is('A and B agree', norm(a.A), norm(b.A)); const w = c.writes; for (let i = 0; i < 3; i++) { a.hide(); await wait(MIN); a.show(); await wait(MIN); } is('idle visits write nothing', c.writes, w);
});
test('saves from before this version still load, runs included', async () => {
  const disk = { 'hexlex:ach': JSON.stringify({ v: 1, un: { key1: CK.t - DAY }, c: { solves: 9, cleanRun: 4, cleanBest: 4 }, s: { wd: [1, 2] }, first: '2026-12-01', seenN: 1, wm: {}, x: { t: CK.t - DAY, best: 80, dry: 3 } }) };
  const c = new Cloud(), a = device({ cloud: c, uid: 'u', disk }); await wait(5e3); a.play(PUZ[0]); await wait(MIN); is('clean run carries on', a.cnt('cleanRun'), 5); is('solves', a.A.c.solves, 10); is('capsule count', c.of('u').x.dry, 3); is('weekdays', c.of('u').s.wd, [1, 2]);
});

/* ----- the game's own site ----- */
const siteTest = (name, f) => test('site: ' + name, async () => { const s = await new Site().open(); try { await f(s); } finally { s.DB.close(); } });
siteTest('the header button says Sign in, then Account, then Sign in again', async (s) => {
  const says = (d) => d.els.acctLbl.textContent, out = device({ site: s, jar: {} }); is('from the first moment', says(out), 'Sign in'); await wait(MIN); is('signed out', [says(out), out.els.acctBtn.hidden], ['Sign in', false]);
  const a = device({ site: s, jar: await s.jar('g1') }); is('no flash of Sign in', says(a), 'Account'); await wait(MIN); is('signed in', says(a), 'Account'); ok(a.els.acctT.textContent, /saved to your account/.test(a.els.acctT.textContent));
  a.play(PUZ[0]); await a.click('acctOut'); is('signed out again', [says(a), a.state], ['Sign in', 'local']); ok('saved on the way out', await (async () => { const c = await s.save(); return PUZ[0].targets.every((t) => t.w in c.wm); })()); is('errors', a.errs(), []);
});
siteTest('two devices signed in at once keep both sets of progress', async (s) => {
  const a = device({ site: s, jar: await s.jar('g1') }), b = device({ site: s, jar: await s.jar('g1') }); await wait(5e3);
  a.play(PUZ[0]); b.play(PUZ[1]); await wait(2 * MIN); for (const d of [a, b]) { d.hide(); await wait(MIN); d.show(); await wait(MIN); }
  is('errors', a.errs().concat(b.errs()), []); const c = await s.save(); for (const p of [PUZ[0], PUZ[1]]) ok('all words are in the account', p.targets.every((t) => t.w in c.wm));
  ok('A and B have each other’s', [a, b].every((d) => [PUZ[0], PUZ[1]].every((p) => p.targets.every((t) => t.w in d.A.wm)))); ok(a.sum(), /synced to your account/.test(a.sum()));
});
siteTest('a save based on an old copy is refused, then merged and sent again', async (s) => {
  const jar = await s.jar('g1'), a = device({ site: s, jar }); await wait(5e3); a.play(PUZ[0]); await wait(MIN); const w = s.writes; let hit = 0;
  // another device saves between this one's read and its write
  s.before = async (p, i) => { if (i.method !== 'PUT') return false; hit++; const [r] = await s.rows('SELECT data FROM saves'), d = JSON.parse(r.data); d.wm.interloper = 1; await s.rows('UPDATE saves SET v = v + 1, data = ?', JSON.stringify(d)); return true; };
  a.play(PUZ[1]); const seen = new Set(); for (let i = 0; i < 60; i++) { await wait(1e3); seen.add(a.state); } is('collided', hit, 1); is('sorted out at once', [...seen], ['cloud']); const c = await s.save(); ok('the other device’s word survived', c.wm.interloper); is('and this one’s solve', c.c.solves, 2); ok('merged here too', a.A.wm.interloper); is('one write got through', s.writes, w + 1);
});
siteTest('signed out: works alone, never calls the server, offers sign-in', async (s) => {
  const a = device({ site: s, jar: {} }); await wait(5e3); a.play(PUZ[0]); a.hide(); a.show(); await wait(HR); is('requests', s.requests, 0); is('solves', a.A.c.solves, 1); is('state', a.state, 'local'); a.AE.open(); ok('says how', /Sign in/.test(a.els.xNote.textContent)); is('sign-in shown', a.els.xIn.hidden, false);
});
siteTest('progress made before signing in comes along', async (s) => {
  const a = device({ site: s, jar: {} }); await wait(5e3); a.play(PUZ[0]); a.close(); const b = device({ site: s, jar: await s.jar('g1'), disk: a.disk }); await wait(MIN); is('in the account', (await s.save()).c.solves, 1); is('state', b.state, 'cloud');
});
siteTest('saves are about 30 seconds apart, plus one on leaving', async (s) => {
  const a = device({ site: s, jar: await s.jar('g1') }); await wait(5e3); const w = s.writes; for (let i = 0; i < 100; i++) { a.AE.setx('best', 1000 - i); await wait(3e3); }
  ok('five minutes of play made ' + (s.writes - w) + ' saves', s.writes - w >= 8 && s.writes - w <= 11); await wait(MIN); const n = s.writes; a.AE.setx('best', 5); await wait(100); a.hide(); await wait(0); is('one on leaving', s.writes, n + 1); is('it was saved', (await s.save()).x.best, 5);
});
siteTest('the server going away and coming back loses nothing', async (s) => {
  const a = device({ site: s, jar: await s.jar('g1') }); await wait(5e3); s.fail = true; a.play(PUZ[0]); await wait(10 * MIN); ok(a.sum(), /trying again/.test(a.sum())); s.fail = null; await wait(6 * MIN); is('solves', (await s.save()).c.solves, 1);
});
siteTest('a sign-in that has ended: says so, keeps playing, and picks up after signing in again', async (s) => {
  const jar = await s.jar('g1'), a = device({ site: s, jar }); await wait(5e3); await s.rows('DELETE FROM sessions'); a.play(PUZ[0]); await wait(MIN); is('state', a.state, 'local'); Object.assign(jar, await s.jar('g1')); a.hide(); a.show(); await wait(MIN); is('state', a.state, 'cloud'); is('solves', (await s.save()).c.solves, 1);
});
siteTest('someone else signing in on this browser never mixes saves', async (s) => {
  const jar = await s.jar('g1'), a = device({ site: s, jar }); await wait(5e3); a.play(PUZ[0]); await wait(MIN); for (const k in jar) delete jar[k]; Object.assign(jar, await s.jar('g2'));   // in another tab
  a.play(PUZ[1]); await wait(MIN); is('only one save', (await s.rows('SELECT * FROM saves')).length, 1); a.hide(); a.show(); await wait(MIN); is('asks', a.state, 'ask'); is('still one', (await s.rows('SELECT * FROM saves')).length, 1);
});
siteTest('deleting the account removes everything, on every device, and keeps this browser’s copy', async (s) => {
  const jar = await s.jar('g1'), a = device({ site: s, jar }), b = device({ site: s, jar: await s.jar('g1') }); await wait(5e3); a.play(PUZ[0]); await wait(MIN); is('note', await a.STORE.note('words', 'zyzzy'), 'ok');
  await a.click('xDelete'); is('one press isn’t enough', (await s.rows('SELECT * FROM users')).length, 1); await a.click('xDelete'); await wait(MIN);
  for (const t of ['users', 'saves', 'sessions', 'notes']) is(t, (await s.rows('SELECT * FROM ' + t)).length, 0); b.play(PUZ[1]); await wait(5 * MIN); is('the other device doesn’t bring it back', (await s.rows('SELECT * FROM saves')).length, 0); is('local copy', a.A.c.solves, 1); is('state', a.state, 'local');
});
siteTest('too big to save: says so', async (s) => { const a = device({ site: s, jar: await s.jar('g1') }); await wait(5e3); a.A.s.pad = Array.from({ length: 20000 }, (_, i) => 'padding-word-' + i); a.play(PUZ[0]); await wait(MIN); ok(a.sum(), /too big/.test(a.sum())); });
siteTest('word notes and live words', async (s) => {
  const a = device({ site: s, jar: await s.jar('g1') }), b = device({ site: s, jar: {} }); await wait(5e3); for (const d of [a, a, b, b]) is('sent', await d.STORE.note('report', 'qoph'), 'ok');
  is('one per player, signed-out ones counted', (await s.rows("SELECT who <> '' AS known, n FROM notes ORDER BY known")), [{ known: 0, n: 2 }, { known: 1, n: 1 }]); is('live words', await a.STORE.liveWords(), { add: 'zzzz' });
  is('not a word', (await s.fetch('/api/note', { method: 'POST', body: '{"field":"words","w":"<b>"}' })).status, 400);
});
siteTest('sign-in: Google and emailed links reach the same player only when the mailbox is proven', async (s) => {
  const id = async (jar) => (await (await s.fetch('/api/me', {}, jar)).json()).id, g = {}, m = {}, other = {}, bad = {};
  await s.google(g, { sub: 'g1', email: 'Pat@gmail.com', email_verified: true }); const send = (email, h) => s.fetch('/auth/email', { method: 'POST', body: JSON.stringify({ email }), headers: h });
  is('sent', (await send('pat@gmail.com')).status, 200); const link = new URL(s.mails[0]), t = link.searchParams.get('t'), use = (jar) => s.fetch('/auth/email/use', { method: 'POST', body: 't=' + t }, jar);
  is('opening it uses nothing up', (await s.fetch(link.pathname + link.search)).status, 200); is('signs in', (await use(m)).status, 303); is('works once', (await use({})).status, 400); is('same player', await id(m), await id(g));
  await s.google(other, { sub: 'g2', email: 'pat@elsewhere.test', email_verified: true }); await send('pat@elsewhere.test'); const l2 = new URL(s.mails[1]); const m2 = {}; await s.fetch('/auth/email/use', { method: 'POST', body: 't=' + l2.searchParams.get('t') }, m2); ok('an address Google doesn’t run stays apart', (await id(m2)) !== (await id(other)));
  is('wrong state', (await s.google(bad, { sub: 'g1', state: 'forged' })).status, 400); is('wrong audience', (await s.google(bad, { sub: 'g1', aud: 'someone else' })).status, 502); is('wrong nonce', (await s.google(bad, { sub: 'g1', nonce: 'x' })).status, 502); ok('not signed in', !bad['__Host-hx']);
  is('another site can’t act', (await s.fetch('/auth/out', { method: 'POST', headers: { origin: 'https://evil.test' } }, g)).status, 403); for (let i = 0; i < 2; i++) await send('pat@gmail.com'); is('limited', (await send('pat@gmail.com')).status, 429);
  const dump = JSON.stringify([await s.rows('SELECT * FROM users'), await s.rows('SELECT * FROM links'), await s.rows('SELECT * FROM hits')]); ok('no address is stored', !/pat|gmail|elsewhere/i.test(dump)); ok('no token is stored', !dump.includes(t));
});

if (require.main === module) (async () => {
  let bad = 0; const run = tests.filter(([n]) => !ONLY || n.startsWith('site: ') === (ONLY === 'site')); for (const [name, f] of run) { timers = []; CK.t = Date.parse('2026-12-07T10:00:00'); try { await f(); console.log('ok    ' + name); } catch (e) { bad++; console.log('FAIL  ' + name + '\n        ' + String(e.message || JSON.stringify(e)).slice(0, 400)); } }
  console.log(`${run.length - bad}/${run.length} pass`); process.exit(bad ? 1 : 0);
})();
