#!/usr/bin/env node
// Inline the media modules (and their panel thumbnails) and the skin packs (skins-src/<k>.js) into hexalexagon.html.
//   node media-src/build.js            inline media-src/<id>.js plus any thumbs already in media-src/thumbs/
//   node media-src/build.js --thumbs   first re-shoot every thumbnail from the live game (needs the dev server on :8766)
// Run it only when no one is testing ports: once a module is inlined, ?mtest=<id> uses the inlined copy.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const DIR = __dirname, ROOT = path.join(DIR, '..'), HTML = path.join(ROOT, 'hexalexagon.html'), TH = path.join(DIR, 'thumbs');
const ORDER = ['collage', 'riso', 'lino', 'engraving', 'graphite', 'felt', 'stitch', 'crayon', 'halftone', 'watercolour', 'marbled', 'mosaic', 'garden'];
const ids = ORDER.filter((id) => fs.existsSync(path.join(DIR, id + '.js')));
fs.mkdirSync(TH, { recursive: true });
if (process.argv.includes('--thumbs')) {
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'mthumb-'));
  for (const id of ids) {
    const png = path.join(tmp, id + '.png'), crop = path.join(tmp, id + '-c.png'), jpg = path.join(TH, id + '.jpg');
    execFileSync('node', [path.join(DIR, 'shot.js'), png, '--medium', id, '--clip', 'tray', '--q', 'found=3&sel=3', '--wait', '600'], { stdio: 'inherit' });
    const [w, h] = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', png]).toString().match(/\d+(?=\n|$)/g).map(Number);
    const cw = Math.round(Math.min(w * 0.94, h * 0.94 * 76 / 56)), ch = Math.round(cw * 56 / 76);
    execFileSync('sips', ['-c', String(ch), String(cw), png, '--out', crop], { stdio: 'ignore' });
    execFileSync('sips', ['-z', '112', '152', '-s', 'format', 'jpeg', '-s', 'formatOptions', '72', crop, '--out', jpg], { stdio: 'ignore' });
    console.log('thumb', id, fs.statSync(jpg).size, 'bytes');
  }
}
let html = fs.readFileSync(HTML, 'utf8');
const put = (tag, body) => {
  const a = `/* ${tag} */`, b = `/* /${tag} */`, i = html.indexOf(a), j = html.indexOf(b);
  if (i < 0 || j < i) throw new Error('markers missing: ' + tag);
  html = html.slice(0, i + a.length) + '\n' + body + (body ? '\n' : '') + html.slice(j);
};
const mods = ids.map((id) => {
  const src = fs.readFileSync(path.join(DIR, id + '.js'), 'utf8').trim();
  if (/<\/script/i.test(src)) throw new Error(id + ': contains </script');
  return `/* ---- medium: ${id} ---- */\n${src}`;
});
put('MEDIA:MODULES', mods.join('\n'));
const thumbs = ids.filter((id) => fs.existsSync(path.join(TH, id + '.jpg'))).map((id) => `MEDIA_THUMB.${id} = 'data:image/jpeg;base64,${fs.readFileSync(path.join(TH, id + '.jpg')).toString('base64')}';`);
put('MEDIA:THUMBS', thumbs.join('\n'));
const SK = path.join(ROOT, 'skins-src'), skins = ['tray', 'finish', 'font', 'counts', 'walls', 'trail', 'party'].filter((k) => fs.existsSync(path.join(SK, k + '.js')));
put('SKINS:MODULES', skins.map((k) => { const src = fs.readFileSync(path.join(SK, k + '.js'), 'utf8').trim(); if (/<\/script/i.test(src)) throw new Error(k + ': contains </script'); return `/* ---- skins: ${k} ---- */\n${src}`; }).join('\n'));
fs.writeFileSync(HTML, html);
console.log(`inlined ${ids.length} media (${ids.join(', ')}), ${thumbs.length} thumbs, skins: ${skins.join(', ') || 'none'}; hexalexagon.html is now ${(html.length / 1024).toFixed(0)} KB`);
