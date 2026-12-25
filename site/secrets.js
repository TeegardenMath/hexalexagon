#!/usr/bin/env node
// Gives the live site its two secrets, without showing them to anyone. Charlie runs this once, after the first deploy:
//   node site/secrets.js            uses the newest client_secret_*.json in Downloads (Google's "Download JSON" button)
//   node site/secrets.js --check    says what it would do, and changes nothing
// PEPPER is made up here and kept in this Mac's Keychain as "hexalexagon-pepper". It is never replaced: a new one would lock out players who use emailed links.
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), { spawnSync } = require('child_process');
const CHECK = process.argv.includes('--check'), NAME = process.env.HEX_KEYCHAIN || 'hexalexagon-pepper', DIR = process.env.HEX_DOWNLOADS || path.join(os.homedir(), 'Downloads');
const stop = (t) => { console.error('\n' + t); process.exit(1); };
const security = (args, input) => spawnSync('security', args, { input, encoding: 'utf8' });
const pepperNow = () => { const r = security(['find-generic-password', '-s', NAME, '-w']); if (r.status === 0) return r.stdout.trim(); if (r.status === 44) return null; return stop('Couldn’t read the Keychain, so nothing was changed: ' + r.stderr.trim()); };   // 44: no such item

const file = fs.readdirSync(DIR).filter((f) => /^client_secret_.*\.json$/.test(f)).map((f) => path.join(DIR, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
if (!file) stop('No client_secret_….json in Downloads. In Google Cloud, open the client and press Download JSON.');
let web; try { web = JSON.parse(fs.readFileSync(file, 'utf8')).web; } catch (e) { /* not JSON */ }
if (!web || !web.client_id || !web.client_secret) stop(file + ' isn’t a "Web application" client.');
const conf = path.join(__dirname, 'wrangler.jsonc'), text = fs.readFileSync(conf, 'utf8'), want = `"GOOGLE_CLIENT_ID": "${web.client_id}"`, next = text.replace(/"GOOGLE_CLIENT_ID": "[^"]*"/, () => want);
if (!next.includes(want)) stop('Couldn’t find GOOGLE_CLIENT_ID in wrangler.jsonc.');
let pepper = pepperNow();
console.log(`Google client: from ${path.basename(file)}\nPEPPER: ${pepper ? 'already in your Keychain, will reuse it' : 'will be made and saved in your Keychain'}`);
if (CHECK) { console.log('Checked only. Nothing was changed.'); process.exit(0); }
if (!pepper) {
  pepper = crypto.randomBytes(32).toString('base64url');
  security(['-i'], `add-generic-password -a hexalexagon -s ${NAME} -w ${pepper}\n`);   // on stdin, so it never shows in the list of running programs
  if (pepperNow() !== pepper) stop('The Keychain didn’t keep PEPPER, so nothing was sent.');
}
if (process.env.HEX_KEYCHAIN) { console.log('Test run: stopping before Cloudflare.'); process.exit(0); }
fs.writeFileSync(conf, next);   // the client ID isn't secret: it is in every sign-in address
for (const [k, v] of [['GOOGLE_CLIENT_SECRET', web.client_secret], ['PEPPER', pepper]]) {
  const r = spawnSync('npx', ['--no-install', 'wrangler', 'secret', 'put', k], { cwd: __dirname, input: v, stdio: ['pipe', 'inherit', 'inherit'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  if (r.status !== 0) stop(`Cloudflare didn’t take ${k}. It’s safe to run this again.`);
}
console.log(`\nDone. You can delete ${file} now.`);
