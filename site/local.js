// Runs the real site/worker.js on this computer, with a SQLite database in place of D1. Shared by site/dev.js and tools/synctest.js.
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
function database(file = ':memory:') {
  const p = spawn('python3', [path.join(__dirname, 'd1local.py'), file], { stdio: ['pipe', 'pipe', 'inherit'] }), waiting = []; let buf = '';
  p.stdout.setEncoding('utf8').on('data', (d) => { buf += d; for (let i; (i = buf.indexOf('\n')) >= 0; buf = buf.slice(i + 1)) { const m = JSON.parse(buf.slice(0, i)), w = waiting.shift(); if (m.err) w[1](new Error('D1: ' + m.err)); else w[0](m.ok); } });
  p.on('exit', () => { for (const w of waiting.splice(0)) w[1](new Error('database stopped')); });
  const send = (o) => new Promise((yes, no) => { waiting.push([yes, no]); p.stdin.write(JSON.stringify(o) + '\n'); });
  const prepare = (sql, args = []) => ({ q: [sql, args], bind: (...a) => prepare(sql, a), run: async () => (await send({ run: [[sql, args]] }))[0], all: async () => (await send({ run: [[sql, args]] }))[0], first: async () => (await send({ run: [[sql, args]] }))[0].results[0] || null });
  return { prepare, batch: (l) => send({ run: l.map((s) => s.q) }), ready: send({ script: fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8') }), close: () => p.stdin.end() };
}
// worker.js is an ES module without a package.json to say so
const worker = async () => (await import('data:text/javascript;base64,' + fs.readFileSync(path.join(__dirname, 'worker.js')).toString('base64'))).default;
module.exports = { database, worker };
