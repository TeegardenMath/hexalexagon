#!/usr/bin/env node
// Screenshot the real game with a medium on, once it is ready (headless Chrome over the DevTools protocol; no packages).
//   node media-src/shot.js <out.png> [--medium riso] [--q "found=5&sel=4"] [--hash abcde] [--w 1240 --h 820] [--scale 1]
//                          [--dark] [--motion] [--clip tray|board|panel|page] [--eval "js before the shot"] [--wait 400]
//                          [--port 8766] [--url full-url-instead]
// Reduced motion is emulated by default (the celebration then draws a still frame); --motion turns that off.
// Prints the page title (timings) and the <body data-m*> values. Needs the dev server: python3 -m http.server 8766
const http = require('http'), crypto = require('crypto'), fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const argv = process.argv.slice(2), out = argv[0], opt = {};
for (let i = 1; i < argv.length; i++) if (argv[i].startsWith('--')) { const k = argv[i].slice(2), v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; opt[k] = v; }
if (!out) { console.error('usage: node shot.js out.png [--medium id] ...'); process.exit(2); }
const W = +(opt.w || 1240), H = +(opt.h || 820), SCALE = +(opt.scale || 1), PORT = opt.port || 8766;
const q = [opt.medium ? 'mtest=' + opt.medium : '', opt.q || ''].filter(Boolean).join('&');
const url = opt.url || `http://localhost:${PORT}/hexalexagon.html${q ? '?' + q : ''}#${opt.hash || 'abcde'}`;
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'mshot-'));
let dport = 0, chrome = null;
const bye = (code) => { try { chrome && chrome.kill('SIGKILL'); } catch (e) {} try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) {} process.exit(code); };
const freePort = () => new Promise((res) => { const srv = require('net').createServer(); srv.listen(0, '127.0.0.1', () => { const p = srv.address().port; srv.close(() => res(p)); }); });
const launch = () => spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', `--remote-debugging-port=${dport}`, `--user-data-dir=${prof}`, `--window-size=${W},${H}`, 'about:blank'], { stdio: 'ignore' });
setTimeout(() => { console.error('timed out'); bye(3); }, +(opt.timeout || 90000));
const getJSON = (p) => new Promise((res, rej) => http.get({ host: '127.0.0.1', port: dport, path: p }, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } }); }).on('error', rej));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function ws(u) {   // a minimal websocket client: text frames only, which is all the protocol needs
  return new Promise((resolve, reject) => {
    const { hostname, port, pathname } = new URL(u), key = crypto.randomBytes(16).toString('base64');
    const req = http.request({ host: hostname, port, path: pathname, headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Key': key, 'Sec-WebSocket-Version': '13' } });
    req.on('upgrade', (res, sock) => {
      let buf = Buffer.alloc(0), parts = []; const handlers = [];
      sock.on('data', (d) => {
        buf = Buffer.concat([buf, d]);
        for (;;) {
          if (buf.length < 2) break; const fin = buf[0] & 0x80, op = buf[0] & 15; let len = buf[1] & 127, off = 2;
          if (len === 126) { if (buf.length < 4) break; len = buf.readUInt16BE(2); off = 4; } else if (len === 127) { if (buf.length < 10) break; len = Number(buf.readBigUInt64BE(2)); off = 10; }
          if (buf.length < off + len) break;
          const payload = buf.slice(off, off + len); buf = buf.slice(off + len);
          if (op === 1 || op === 0) { parts.push(payload); if (fin) { const msg = Buffer.concat(parts).toString('utf8'); parts = []; for (const h of handlers) h(msg); } }
        }
      });
      const send = (str) => { const p = Buffer.from(str), mask = crypto.randomBytes(4); let head; if (p.length < 126) { head = Buffer.from([0x81, 0x80 | p.length]); } else if (p.length < 65536) { head = Buffer.alloc(4); head[0] = 0x81; head[1] = 0x80 | 126; head.writeUInt16BE(p.length, 2); } else { head = Buffer.alloc(10); head[0] = 0x81; head[1] = 0x80 | 127; head.writeBigUInt64BE(BigInt(p.length), 2); } const m = Buffer.alloc(p.length); for (let i = 0; i < p.length; i++) m[i] = p[i] ^ mask[i & 3]; sock.write(Buffer.concat([head, mask, m])); };
      resolve({ send, on: (h) => handlers.push(h) });
    });
    req.on('error', reject); req.end();
  });
}
(async () => {
  dport = await freePort(); chrome = launch();   // a free port of our own, so parallel runs never share a Chrome
  let tabs; for (let i = 0; i < 60; i++) { try { tabs = await getJSON('/json'); if (tabs.some((t) => t.type === 'page')) break; } catch (e) {} await sleep(150); }
  const tab = tabs.find((t) => t.type === 'page'), c = await ws(tab.webSocketDebuggerUrl); let id = 0; const wait = {};
  c.on((m) => { const o = JSON.parse(m); if (opt.debug && !o.id) console.error("evt", o.method, m.length); if (o.id && wait[o.id]) { wait[o.id](o); delete wait[o.id]; } });
  const cmd = (method, params = {}) => new Promise((r) => { const i = ++id; wait[i] = r; c.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => { const r = await cmd('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); return r.result && r.result.result ? r.result.result.value : undefined; };
  await cmd('Page.enable'); await cmd('Runtime.enable');
  await cmd('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: SCALE, mobile: false });
  const media = [{ name: 'prefers-color-scheme', value: opt.dark ? 'dark' : 'light' }]; if (!opt.motion) media.push({ name: 'prefers-reduced-motion', value: 'reduce' });
  await cmd('Emulation.setEmulatedMedia', { features: media });
  await cmd('Page.navigate', { url });
  let ready = null; for (let i = 0; i < 400; i++) { await sleep(150); if (opt.debug && i % 10 === 0) console.error(i, await ev("document.title + ' ' + (document.getElementById('loading')||{}).textContent + ' ' + JSON.stringify(document.body && document.body.dataset)")); ready = await ev(`document.body && (document.body.dataset.mready || (!document.getElementById('loading') || document.getElementById('loading').hidden) && ${opt.medium ? 'false' : 'true'})`); if (ready) break; }
  try { await ev('document.fonts.ready.then(() => 1)'); } catch (e) {}
  if (opt.eval) await ev(`(async () => { ${opt.eval} })()`);
  await sleep(+(opt.wait || 500));
  let clip; const sel = { tray: '.tray', board: '#board', panel: '#stylePanel', page: null }[opt.clip || 'page'];
  if (sel) { const r = await ev(`(() => { const e = document.querySelector('${sel}'); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; })()`); if (r) clip = { x: r[0], y: r[1], width: r[2], height: r[3], scale: 1 }; }
  const shot = await cmd('Page.captureScreenshot', Object.assign({ format: 'png', captureBeyondViewport: false }, clip ? { clip } : {}));
  fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
  const info = await ev(`JSON.stringify({ title: document.title, ready: document.body.dataset.mready, build: document.body.dataset.mbuild, redraw: document.body.dataset.mdraw, move: document.body.dataset.mmove, err: document.body.dataset.merr })`);
  console.log(info);
  bye(0);
})().catch((e) => { console.error(e); bye(1); });
