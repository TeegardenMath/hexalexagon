# Hexcessive

A hexagonal word-search puzzle. Trace words through touching tiles; every tile's number counts how many hidden target words still use it, and walls appear once no unfound word crosses an edge. Around it: daily puzzles, board layouts and rule modes, a few hundred (mostly secret) achievements, and a capsule machine full of hand-made paper, print and textile styles.

Play it: https://hexcessive.com or https://claude.ai/artifact/VFsUwseb6b4j6jCZW7m8xW

Inspired by [Hexalexagons](https://hexalexagons.com/), a daily word game by Michelle Fullwood. Until 2026-12-25 this game was called Hexalexagon; files, the database and other internals keep that name.

## Layout

- `hexalexagon.html`: the whole game in one file (generator, board, achievements, styles).
- `words.json`: the packed word list the game loads.
- `media-src/`: the twelve "media" style packs (collage, riso, lino, …), plus `build.js`, which inlines them and `skins-src/` into `hexalexagon.html`, and `shot.js`, a headless screenshot tool. `CONTRACT.md` describes the hooks a medium implements.
- `skins-src/`: the per-category skin packs (tray, finish, font, counts, walls, trail, party). See `SKINS.md`.
- `tools/`: checks that test the real game: puzzle codes never change, the achievement simulator, token economy. See `tools/README.md`.
- `site/`: everything needed to run the game on its own site with sign-in and synced progress. Live at https://hexcessive.com; see `site/README.md`.
- `review/`: a page for reviewing word-list decisions.
- `mockups/`: early style mockups.

## Running locally

```bash
python3 -m http.server 8766
```

Then open http://localhost:8766/hexalexagon.html. After editing anything in `media-src/` or `skins-src/`, run `node media-src/build.js` to re-inline it.

Puzzle codes are deterministic: never change the generator in a way that alters existing codes or layouts. Before releasing, run `node tools/codes.js` and `node tools/achsim.js`.
