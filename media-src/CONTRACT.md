# Porting a physical medium into Hexalexagon

Charlie approved 12 media from preview mockups in `mockups/media/<id>.html`, each with a PNG of the same name. Each one is now being ported into the real game, `hexalexagon.html`, as a module. **The approved preview is the spec: the port must look the same.** Charlie went through up to four review rounds per medium to get there, so don't redesign anything. Your job is a faithful, fast and robust port.

You write exactly one file: `media-src/<id>.js`. Don't edit `hexalexagon.html` or any other file; the game's maintainer inlines modules later. Keep test renders in your own scratch dir. If the contract is missing something you need, work around it inside your module and say so in your report.

## How the game uses a medium

The Style panel has eight categories, and a medium contributes one item to each:

| Category | Key | What your piece draws |
|---|---|---|
| Tiles | `palette` | your 9-step `ramp` (the game draws the colour chips) |
| Tray | `tray` | the surface the board sits on |
| Finish | `finish` | the tile body: material, edges, shadows, selected state |
| Letters | `font` | the letter on each tile |
| Counts | `counts` | the number of uses left on each tile |
| Walls | `walls` | one continuous run of wall |
| Trail | `trail` | the path of the word being traced |
| Celebration | `party` | a canvas animation when a puzzle is solved |

A **Medium** item at the top of the panel turns on all eight pieces at once. Players can also **mix and match**: your walls may sit on classic tiles, your finish may wear another medium's palette, or a classic font may sit on your tiles. **Every piece must work alone, next to any other piece.** Watch especially for:

- **`finish` takes any fill colour.** It must look right in any palette: the classic ramp, pastel, near-black, another medium's ramp, and the "blind" rule's single colour. Cache by fill colour, not by ramp index. `t.idx` (0–8) is there if you need it, but it is only a hint.
- **`font` and `counts` may sit on a foreign tile.** If your letters assume your own tile underneath (a label, roundel or plate behind them), that's fine: draw the backing yourself. If they print straight onto the tile, choose their colour from `t.tc` (the contrast ink the tile asks for) and `t.bg` (the colour behind the letter). They must read on every tile.
- **`walls` and `trail` sit over any tiles.** They must stay visible on light, dark and busy tiles, and the trail must never hide a letter.
- **`tray` sits behind any tiles.**
- **The board's geometry changes.** There are seven layouts with 15–31 tiles; `big-xxxxx` is 31 tiles and `ring-xxxxx` has a hole in the middle. Players can also rotate the board in 60° steps. Keep your light coming from the upper left on screen. The game redraws everything after a rotation, so per-tile shading with a fixed screen-space light direction works. During the 340 ms turn animation the game counter-rotates every `<text>` in a tile group about the tile centre so letters stay upright; give anything else that should stay upright (a letter drawn as an `<image>` or `<path>`) `class="upright"`, and it gets the same treatment (its own transform is kept).

## Module shape

```js
defMedium((() => {
  const ID = 'riso', P = 'm-riso-';          // every SVG id you create starts with P
  const cache = new Map();                    // per-fill / per-letter caches live in the closure
  return {
    id: ID,
    name: 'Risograph',                        // the Medium item's name
    blurb: 'Three drums, cheap stock, everything slightly off register.',   // one line for the panel
    fonts: ['Archivo Black', 'Courier Prime:wght@700'],   // Google Fonts css2 family specs; loaded when built
    ramp: ['#…' x9],                          // the medium's palette (1 → 9+); becomes its Tiles item
    names: {                                  // item names, 1–3 words each, like the existing items (Card Table, Picket Fence, Bevelled, Typewriter, Tally Marks, Velvet Rope, String of Pearls, Ticker Tape)
      palette: 'Riso Inks', tray: 'Zine Stock', finish: 'Misregistered', font: 'Riso Caps', counts: 'Numbering Stamp', walls: 'Blue Rule', trail: 'Fluoro Line', party: 'Misprints',
    },
    build(H) { /* heavy one-off work: canvases, textures, sprite sheets. Store results on `this` or in the closure. */ },
    defs(defs, H) { /* once, after build: add shared <pattern>/<filter>/<linearGradient>… to the game's global <defs>, ids prefixed with P */ },
    tray:   { light: true, apply(el, H) {}, under(g, H, info) {}, gone(g, t, H) {} },
    finish: { tile(g, t, H) {}, ink(t, H) { return null; } },
    font:   { letter(g, t, H) {} },
    counts: { count(g, t, H) {} },
    walls:  { wall(g, pts, H) {} },
    trail:  { trail(g, pts, H, info) {} },
    party:  { start(ctx, W, Ht, cx, cy, H, info) { return { dur: 3200, stillT: 1100, frame(t, k, fade) {} }; } },
    preview: { tray(H) {}, finish(H) {}, font(H) {}, counts(H) {}, walls(H) {}, trail(H) {}, party(H) {} },
  };
})());
```

### When each hook runs

- **Module evaluation** must not touch the DOM or do any work. Wrap everything in the IIFE, as shown, and leave no globals.
- **`build(H)`** runs once, the first time any of your pieces is worn, while the game shows "Unpacking Risograph…". Do all heavy work here.
  - **Budget:** at most ~2.5 s (target ≤ 1.5 s). Measure it and report it.
  - **Context:** `this` is the module object.
  - **Fonts:** they may not have loaded yet. Don't rasterise text in `build`. Draw text as SVG `<text>`, which re-renders once the font arrives (the game redraws the board when a font loads). If you must bake text into canvases, do it lazily per tile and key the cache on `document.fonts.check(...)`.
- **`defs(defs, H)`** runs once, right after `build`. `defs` is a `<defs>` element in a hidden `<svg>` shared by the whole page. The board, panel previews and the capsule screen can all reference its ids with `url(#…)`. Never add defs per tile or per draw.
- **The whole board is rebuilt from scratch** (`drawBoard`) on every found word, rotation, look change and load. That covers the tray underlay, every tile (finish, letter, count), walls and trail. When the player selects or deselects a tile, only that tile's group is cleared and redrawn, so `t.sel` changes.
  - **Per-move budget:** a full redraw ≤ 15 ms on 19 tiles and ≤ 30 ms on 31. Each tile should be a handful of elements, using cached `<image href=dataURL>` sprites or shared patterns and filters.
  - **No per-draw canvas work** beyond a cache miss.
  - **Per-tile SVG filters are expensive.** A shared filter used by many elements is fine; distinct filters per tile are not.

### The tile object `t` (finish, font, counts)

| Field | Meaning |
|---|---|
| `i` | tile index (stable within a puzzle; use it, with `x,y`, to seed per-tile randomness) |
| `x, y` | centre in board units; the tile is a pointy-top hexagon, radius `H.R` = 47, centres 86.6 apart |
| `n` | count of uses left (1…12; 9+ share the last colour) |
| `idx` | ramp index 0–8 = `min(n,9)-1` |
| `fill` | the colour from the current palette (yours or anyone's) |
| `tc` | ink that reads on this tile: the game's choice, or your `finish.ink()` if it returns one |
| `bg` | the colour actually behind the letter: `fill`, or cream `#fff6dc` for a selected classic tile |
| `letter` | uppercase letter, or `'?'` under the fog rule (`fog: true`) |
| `sel` | the tile is in the current trace |
| `blind` | the "blind" rule is on: every tile has the same fill, and counts are not drawn at all |
| `rot` | board rotation 0–5 (informational) |

`H.R` is 47: tiles are drawn at that radius. The preview mockups used the same geometry.

## Each hook

### Layer order

Each `drawBoard` appends these groups to the board SVG, bottom to top:

1. `tray.under` (the bed between and around the tiles)
2. `tray.gone` (empty slots)
3. tiles: one `<g class="tile">` each, holding `finish.tile`, then `font.letter`, then `counts.count`
4. the hint glow
5. classic wall halos (only when the walls are not a medium's)
6. walls: one `<g class="mwall">` per run
7. the trail

So walls sit over every tile, and the trail sits over walls and letters. Nothing draws after the trail, so an effect that should cover the whole board (light, weather) has to be split: one part in `tray.under`, one part on each tile in `finish.tile`.

### `finish.tile(g, t, H)`
Append the tile body to `g`, a `<g class="tile">`, before the letter and count are added on top. This covers:
- material, texture, edges and the shadow it casts
- **the selected state**, when `t.sel` is true. It must read clearly, as in your preview (lifted, glowing, circled, reprinted…).

Don't draw the letter or the count here; your `font` and `counts` pieces do that, and they may be swapped for others. If your preview baked letters into tile sprites (stitch, mosaic), split them:
- `finish` draws the blank tile.
- `font` draws the letter in the same technique.

The physical honesty can bend a little. For example, gold leaf drawn as its own layer still looks "under the glass" if you overlay the cap's highlight in the letter piece.

### `tray.gone(g, t, H)` (optional)
Draws the empty slot left by a used-up tile, e.g. bare cloth, an empty mortar socket, or a pencil outline. The slot belongs to the **tray**, not the tiles: it is drawn whenever your tray is worn, under any finish (other tiles on your garden bed leave dirt; your stones on a velvet tray leave velvet). So draw it as part of your surface, and don't assume your own tiles are around it. If you omit it, the game's dashed outline is used.

### `finish.ink(t, H)` (optional)
Return the colour that classic letters and counts should use on your tile, or `null` for the game's default. Use it if your tile changes the colour under the letter, e.g. light paper or a selected tile that lightens.

### `font.letter(g, t, H)`
Draw `t.letter` centred at about `(t.x, t.y - 4)`, the same size as in your preview. It must:
- read on any finish
- handle `'?'`
- handle `t.sel` if your preview styled selected letters (e.g. reprinted in red)

### `counts.count(g, t, H)`
Draw the count `t.n` under the letter, at about `(t.x, t.y + 26…30)`. It must handle 1–12; 10, 11 and 12 are two digits.

### `walls.wall(g, pts, H)`
Draw **one continuous run**, `pts = [x1,y1,x2,y2,…]` with 2+ points (bends included), as one stroke, strip, thread or bar.
- The game calls this once per run.
- New walls fade in (the game animates the `<g>`).
- Walls lie on tile edges, between tiles; three can meet at a corner.

### `trail.trail(g, pts, H, info)`
Draw the trace through tile centres, `pts = [[x,y],…]` with 2+ points. `info.cells` gives the tile indexes.
- It is redrawn whenever the selection changes.
- It must read over every colour and never hide a letter.
- Sharp 60°/120° turns happen.

### `tray.apply(el, H)`
Style the tray `<div>`:
- **What to set:** `el.style.background*`, `borderRadius`, `boxShadow`, `border`, `color`.
- **Size:** it is fluid, from about 340 px on phones up to about 640 px wide, and holds the board SVG plus two small round rotate buttons in its top corners. Use textures that tile, or `cover` sizing, so it looks right at any size.
- **What gets reset:** before every `apply`, the game clears `el.style` and resets classes to `tray mtray`.
- **`light: true`:** set this if your surface is light, so the game's rotate buttons and loading text switch to dark ink.

### `tray.under(g, H, info)` (optional)
Draws in board coordinates under everything else. Use it for things that belong to the board rather than the box:
- a mortar bed
- the cloth inside a hoop
- a plate-mark
- coloured light pools

It is called each `drawBoard`. `info.cells` is a list of `{i, x, y, live}`.

### `party.start(ctx, W, Ht, cx, cy, H, info)`
Runs when a puzzle is solved (and as a preview in the panel).

**What you get:**
- `ctx`: a full-window 2D canvas context, in CSS pixels; the game has already applied DPR scaling.
- `(cx, cy)`: the board's centre.
- `info`:
  - `words`: the solved words joined
  - `ramp`: the current palette
  - `board`: the board's DOMRect
  - `mode`

**What to return:** `{ dur, stillT, frame(t, k, fade) }`.
- **Timing:** `t` is ms since start, and `k` is the frame-time factor (1 ≈ 16.7 ms).
- **Canvas handling:** the game clears the canvas, applies the fade via `globalAlpha`, then calls `frame`, so draw the whole frame each time.
- **Duration:** keep `dur` between 2.5 and 4.5 s.
- **Reduced motion:** with reduced motion on, the game calls `frame` for every 16 ms step up to `stillT` (default 1100 ms) and keeps three snapshots: at `stillT`, `stillT + 380` and `stillT + 760`. It fades the first in, slowly dissolves to the second and third, then fades out (opacity only, about 3.7 s). Pick a `stillT` where the scene is full and pretty, and where things have moved a little but not much 760 ms later. Charlie runs with Reduce Motion on, so these frames matter.

Use the celebration from your preview's `pieces.celebration` line (and the card's vignette, if it had one).

### `preview.*(H)`
**Cheap** SVG markup strings for the Style panel and the capsule screen.
- **Size:** each fills a 56×42 px box; use `<svg viewBox="-28 -21 56 42">` or similar. The game shows bigger boxes on the capsule screen, so the art must scale.
- **Cost:** they run without `build()`, so draw small vector art in your medium's style:
  - `tray`: a swatch of the surface
  - `finish`: one tile
  - `font`: a letter or two
  - `counts`: a tile corner with a number
  - `walls`: a short bent wall
  - `trail`: a short trail
  - `party`: a few flying bits
- **Ids:** use ids that are unique per call (`P + 'pv' + Math.random()`), or none.
- **Fallbacks:** the whole-medium item and the palette are drawn by the game. A missing preview falls back to a thumbnail of your mockup.

## `H` (helpers the game passes in)

| Helper | What it gives you |
|---|---|
| `mk(tag, attrs)` | creates an SVG element (append it yourself) |
| `NS` | the SVG namespace |
| `hexPts(cx, cy, r)` | the `points` string for a pointy-top hexagon |
| `hexXY(cx, cy, r)` | the same hexagon as `[[x,y]…]` |
| `S` (50), `R` (47) | board geometry |
| `RAMP` | the game's classic ramp |
| `rng(seed)` | a seeded random in [0,1) |
| `hash(...values)` | a 32-bit seed from anything, e.g. `H.rng(H.hash(ID, t.i, t.x, t.y))` |
| `canvas(w, h)` | creates a canvas |
| `defs` | the shared global `<defs>` |
| `dark()` | is dark mode on (the page around the tray is dark) |
| `still()` | reduced motion |
| `ramp()` | the current palette array |
| `fill(n)` | the current fill for count `n` |
| `ink(n)` | the game's ink for count `n` |
| `lum(hex)` | relative luminance |
| `chain(segs)` | joins `[[x1,y1,x2,y2],…]` into runs, if you need it for your own drawings |

## Testing in the real game

The dev server must be running (`python3 -m http.server 8766` in the project folder; it usually already is). Render with:

```
node media-src/shot.js <out.png> --medium <id> [--q "…"] [--hash abcde] [--clip tray|board|panel|page] [--scale 2] [--w 390 --h 844] [--dark] [--motion] [--eval "js"]
```

`?mtest=<id>` makes the game:
- load `media-src/<id>.js` (reloaded fresh each time)
- wear your medium
- mark 3 target words as found
- select the first 4 tiles of an unfound target, so there is a trail

It prints the build time, full-redraw time and one count-change redraw time. Query options for `--q`:

| Option | What it does |
|---|---|
| `pieces=finish,walls` | wear only those pieces of yours (the rest classic) |
| `base=palette:neon,finish:glazed` | set the other categories to specific classic items, for mix tests |
| `found=N` | number of words already found (more found means more walls and lower counts) |
| `sel=N` | length of the trace |
| `gone=1` | also use up a tile, so an empty slot shows |
| `rot=0…5` | rotate the board |
| `rules=blind,fog,glass` | turn rules on |
| `panel=1` | open the Style panel (use `--clip panel` and `--eval "document.getElementById('stBody').scrollTop=…"` to find your items) |
| `party=1` | start your celebration; with reduced motion, the default, you'll see the still frame |

Use `--hash big-abcde` for the 31-tile board and `--hash ring-abcde` for the ring.

**Run all of these, look at every PNG, and fix what you see.**
1. The full medium, `--clip tray`, at scale 1 and 2, next to your approved mockup PNG: it should look like the same thing.
2. Phone size: `--w 390 --h 844 --scale 2 --clip tray`. Letters and counts must read instantly.
3. `--dark` (the tray is unchanged, but check nothing looked wrong).
4. The big board, the ring, and `rot=1`.
5. Mixes:
   - `pieces=finish` with `base=palette:neon` and with `base=palette:pencil` (near-black to white)
   - `pieces=font,counts` (your letters on classic tiles)
   - `pieces=walls,trail` (on classic tiles)
   - `pieces=tray`
   - `pieces=finish,palette` with classic letters
6. Rules: `rules=blind`, `rules=fog`, `rules=glass`, and `gone=1`.
7. `found=12` (deep in a puzzle, more walls) and `sel=6`.
8. `party=1`: the still frame, `--clip page`.
9. `panel=1`: your previews in the panel.

**Report back:**
- the file
- the build time, redraw time and count-change time (the title line)
- your item names
- what you split or changed from the preview, and why
- mixes or cases that look weak
- anything the contract made awkward

## Shipping a new medium (after the first twelve)

This contract was written for porting the twelve approved media. A brand-new medium also needs the steps below. Do them only once Charlie has approved the drafts.

1. **Draft without touching the game.** Write `media-src/<id>.js` and render it with `shot.js --medium <id>`. Test mode loads a module that isn't built in straight from `media-src/`, so the shipped game is unaffected until step 2.
2. **Build it in.** Add the id to `ORDER` in `media-src/build.js`, then run `node media-src/build.js --thumbs` (needs the dev server) to shoot its panel thumbnail and inline it. `defMedium` then adds the Medium item and its eight pieces to the Style panel by itself. The pieces join the capsule machine by themselves too, at the rarities in `MRAR`.
3. **Palette.** The ramp must not look like any other colour set: compare it side by side with all of them on a board. It needs Charlie's review like any medium colour.
4. **Achievements** (around `const MPUN` in `hexalexagon.html`):
   - add a punned name to `MPUN`, which creates the "solve a puzzle in the whole <medium>" achievement `med:<id>`;
   - **the `stmedia` ladder's rungs are pinned** (`[3, 6, 12, 13]`, filtered to the media that exist), because achievement ids must never be removed or renamed. Each new medium adds a rung on top with a new name; the top rung's description says "every medium" by itself.
   - **large images:** keep them as separate files (as Garden Path does with `media-src/garden-assets/*.webp`, loaded by relative URL), never inlined; publish them with the artifact at the same paths.
   - run `node tools/achsim.js 60 3` (must say `errors: 0`); after many new achievements, also see `tools/tokens.js`.
5. **Optional:** a preset outfit that uses the new palette or pieces (search for the preset list near `function setLook`).
6. **Before a release:** `node tools/codes.js` must show 73/73, then check the browser console with the medium on.

