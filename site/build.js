#!/usr/bin/env node
// Puts the site's static files in site/public/: the game, its word list and pictures, live word fixes and the privacy page.
//   node site/build.js            Google sign-in only
//   node site/build.js --email    also offer emailed links (once RESEND_KEY and MAIL_FROM are set; see README.md)
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), OUT = path.join(__dirname, 'public');
// new Function (the generator's layouts) needs unsafe-eval; the game is one file with its scripts inside, so unsafe-inline
const HEADERS = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self' data: blob:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
  'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Content-Type-Options': 'nosniff',
};
function build({ email = false, old = 'https://hexalexagon.com' } = {}) {
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(path.join(OUT, 'media-src'), { recursive: true });
  const game = fs.readFileSync(path.join(ROOT, 'hexalexagon.html'), 'utf8');
  // the Claude page adds its own doctype; here it has to be ours, or browsers lay the page out by 1990s rules
  fs.writeFileSync(path.join(OUT, 'index.html'), `<!doctype html>\n<html lang="en">\n<script>window.HEX_SITE=${JSON.stringify({ email, old })}</script>\n<meta name="description" content="A free word puzzle: trace words through a board of hexagonal tiles.">\n` + game);
  fs.copyFileSync(path.join(ROOT, 'words.json'), path.join(OUT, 'words.json'));
  fs.cpSync(path.join(ROOT, 'media-src', 'garden-assets'), path.join(OUT, 'media-src', 'garden-assets'), { recursive: true });
  JSON.parse(fs.readFileSync(path.join(__dirname, 'live-words.json'), 'utf8'));   // a typo here should stop the build, not the game
  for (const f of ['live-words.json', 'privacy.html']) fs.copyFileSync(path.join(__dirname, f), path.join(OUT, f));
  fs.writeFileSync(path.join(OUT, '_headers'), '/*\n' + Object.entries(HEADERS).map(([k, v]) => `  ${k}: ${v}\n`).join(''));
  return OUT;
}
module.exports = { build, HEADERS };
if (require.main === module) console.log('built ' + build({ email: process.argv.includes('--email') }));
