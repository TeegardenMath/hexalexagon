# Tools

Node scripts (no packages needed) that test the real game: each one loads the generator, word list and achievement code straight out of `hexalexagon.html`. Run them from the project folder.

| Script | What it checks | When to run it |
|---|---|---|
| `node tools/codes.js` | 73 fixed puzzle codes (old v1, current v2, every board layout) still build exactly the same boards as in `codes.json`. Exits 1 if any changed. | After touching the generator, the layouts or the word fixes. Before every release. |
| `node tools/achsim.js [days] [perDay]` | Plays a simulated player through the real achievement code. Must say `errors: 0`. Also lists what unlocks when. | After any achievement change. Before every release. |
| `node tools/synctest.js` | Plays several devices against a pretend Claude account, and against the real `site/worker.js` on a local database (`--only=claude` or `--only=site` for half): merging, retries, account switches, damaged or oversized saves. Exits 1 if any check fails. | After touching saving, merging or syncing, or adding an extra (`X('…')`). Before every release. |
| `node tools/longwords.js [N]` | How varied the longest (usually nine-letter) words are across N random puzzles. | When tuning word selection. |
| `node tools/tokens.js [--table]` | Token payouts and the capsule economy; `--table` regenerates the `TOKB` bonus table. Needs three year-long `achsim --json` runs first (see the top of the file). | After adding many achievements, or changing capsule prices. |

Also: `node media-src/shot.js` takes headless screenshots of the game (needs Chrome and the dev server), and `node media-src/build.js` re-inlines the style packs.

`tools/.cache/` holds generated sample puzzles and sim output; it is not committed. Only update `codes.json` (`node tools/codes.js --update`) when adding a new code format or layout, never to make a changed code "pass".
