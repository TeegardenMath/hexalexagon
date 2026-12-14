# Skin packs: remaking the classic style items as physical things

Hexalexagon's Style panel now has 12 **media**, legendary looks ported from approved previews (`media-src/<id>.js`, contract in `media-src/CONTRACT.md`). Each one reads as a real object, not a drawing of one:
- felt you could pick up;
- cross-stitch with ply sheen under one window light;
- smalti that glow from subsurface scattering.

Next to them, the ~70 **classic items** (the common capsules, plus a few unlocked by secret achievements) still look like flat 2014 web UI. Examples:
- a CSS gradient for "Walnut";
- a dashed stroke for "Brick";
- a white circle for "Pearls".

**Your job:** remake every item in one category with the same craft, so that pulling a common capsule also feels like getting a real thing.

You can do genuinely good graphics, so aim high. For each item:
- **Material.** Think about what the real material is, how it is built, and how light behaves in it: the grain, fibre, weave or pores; how thick it is; where it catches a highlight and where it casts a shadow; what translucency, refraction, sheen or specular it has.
- **Model, don't paint.** Model the physical causes rather than painting an adjective on top.
- **Tools.** Per-pixel canvas work is welcome: height fields → normals → lighting, noise, Fresnel, subsurface glow. Bake it once into images, cache it, and hand it to SVG as `<image href>`.
- **Light.** One light, from the upper left on screen, everywhere.
- **Self-review.** Look at your render at 2× and ask: "if this were a photo on someone's phone, would I believe it?" Name what gives it away, and fix that.

## What stays the same
- **Identity.** Every item keeps its id, its name and its character. "Brick" is still red brick; "Ice" is still pale blue ice; "Lava" still glows orange.
  - Players own these items, and achievements name them, so don't turn an item into something else.
  - Where the name is a light effect (Laser Pointer, Comet, Ghost, Fireworks, Shooting Stars, Disco Ball), make it the real physical phenomenon, lit and rendered honestly.
- **The defaults are out of scope.** Leave them as they are: Slate tray, Flat finish, Rounded letters, Digits, Chalk walls, Honey trail, Confetti, Quiet, and the Classic and Colour-safe palettes.
- **Items must mix.** Any item can be worn with any palette, any other piece, and any medium's pieces. Every surface must be readable:
  - on a dark tray (Slate) and on a light one (Graph Paper, a medium's paper);
  - on every tile colour, including the near-black Pencil Box palette and pastels;
  - on all 7 layouts (`big-xxxxx` is 31 tiles, `ring-xxxxx` has a hole in the middle), at rotation, at phone width and in dark mode;
  - under the blind, fog and glass rules.
- **Playability wins over realism:**
  - ramp order;
  - letters readable at 0.5×;
  - counts readable;
  - the trail visible on every colour and never hiding a letter;
  - walls clearly barriers;
  - selected tiles clearly selected.
- **Calm motion.** Charlie plays with Reduce Motion on. Animation is fine, but keep it calm (slow, small, soft) and never strobe. `H.still()` tells you when Reduce Motion is on: honour it with something gentler, not nothing.

## Pack shape
Write `skins-src/<k>.js`. It is a plain script that runs once at load, so it must not touch the DOM at definition time:

```js
defSkins({
  k: 'walls',                 // the category: tray | finish | font | counts | walls | trail | party
  fonts: ['Caveat:wght@700'], // optional: Google font specs to load
  build(H) {},                // once, the first time any item in the pack is worn: keep it fast (see budgets)
  defs(defsEl, H) {},         // optional: append shared <defs> (filters, patterns) once
  items: {
    brick: {
      walls: { wall(g, pts, H) { … } },          // the same piece hook a medium supplies for this category
      preview: (H) => '<svg viewBox="…">…</svg>', // the panel swatch (inline SVG markup; may embed data: images)
    },
    hedge: { walls: { … }, preview: … },
    …
  },
});
```

- **Hooks.** Each item supplies exactly the hook a medium supplies for that category. Signatures, arguments, the tile object `t`, the `H` helpers and their rules are in `media-src/CONTRACT.md`: § "Module shape", § "When each hook runs", § "The tile object", § "Each hook", § "H". Read those sections first.
- **Items without a skin.** An item you leave out keeps its old drawing. Cover every item on your list.
- **Panel previews** sit on a small dark-slate card (about 76×56 px, or 60×60 for some categories). The panel shows locked items greyed out, so to judge your previews, render them on your own test page.
- **Item data.** The old item data in `STYLE` (colours, widths) is still in the file. Read it for reference, but don't edit it.

### Hooks by category, with the item ids
The item list is in `hexalexagon.html`: search for `const STYLE = [`.

**`tray` items:** felt (Card Table), midnight, walnut, cork (Corkboard), chalk (Chalkboard), graph (Graph Paper), denim, gum (Bubblegum), velvet, marble, aurora (Shot Silk: dark iridescent silk with a slow sheen), goldleaf, stars (Night Sky).
- **`tray.apply(el, H)`** styles only the tray box: background layers, border, border-image, box-shadow, padding.
- **`tray.under(g, H, info)`** draws in board units behind the tiles.
- **`tray.light`** must be `true` for light surfaces.
- Baked textures should tile seamlessly, or be sized so they work from 340 px phones up to 640 px wide.

**`finish` items:** pillow, bevel (Bevelled), glazed (Glazed Tile: ceramic glaze), wire (Pencil Outline: coloured-pencil outline on paper), sticker, stamp (Rubber Stamp), gem (Folded Paper: origami facets), wood (Woodgrain).
- `finish.tile` draws the whole tile for any fill colour, and its selected state.
- Cache per fill colour (lazily).
- `finish.ink` picks the letter colour when needed.
- `finish.gone` is no longer called: empty slots now belong to the tray (`tray.gone`), and the classic trays don't have their own yet, so they show the dashed outline. The finish slots stay in the pack for reference until the classic trays get theirs.

**`font` and `counts` items:**
- **Letters:**
  - whisper (Lowercase)
  - serif (Bookish)
  - type (Typewriter)
  - hand (Handwritten)
  - stencil
  - slab
  - comic
  - deco (Art Deco)
  - gothic (Blackletter)
  - tube (Pinstripe: sign-writer's inline letters)
  - ransom (Ransom Note: cut-out magazine letters)
  - pixel (Needlepoint)
- **Counts:** pips (Dice Pips), roman, tally (Tally Marks), words (Spelled Out), binary.
- Keep each typeface; the physical part is how it is made on the tile. For example:
  - typewriter keys struck through a ribbon;
  - a sprayed stencil with overspray;
  - wood-type slab printed with an ink squash;
  - pen-and-ink with pooling at stroke ends;
  - sign-painter's enamel;
  - stitched needlepoint;
  - real dice pips drilled and painted;
  - chalk or pencil tally marks;
  - stamped or carved Roman numerals.
- Letters must still read on every finish and every colour; `t.tc` is the colour the tile asks for.
- If one treatment can't read everywhere, tone it down. A crisp letter beats a muddy realistic one.

**`walls` items:** picket (Picket Fence), brick, hedge, rope, ice, gold (Gold Bar), laser (Red Thread: red thread between pins), lava, velvet (Velvet Rope: rope between brass posts), field (Washi Tape).
- `walls.wall(g, pts, H)` draws one continuous run through every bend.

**`trail` items:** ink, pencil, neon (Highlighter), pearls (String of Pearls), snail (Snail Trail), laser (Laser Pointer), comet, ghost, thread (Gold Thread), rainbow.
- `trail.trail(g, pts, H, info)` is redrawn on every tap, so keep it cheap.
- It is drawn above the tiles, so it must never hide a letter. Several media solved this by keeping the line clear of the tile centres, or by letting the letter show through.

**`party` items:**
- balloons
- fireworks
- letters (Letter Rain: the solved words)
- bubbles
- stars (Shooting Stars)
- hexes (Hex Burst)
- ticker (Ticker Tape)
- nova (Party Poppers: two paper party poppers firing curly streamers and paper confetti)
- disco (Disco Ball)

How the party hook works:
- `party.start(ctx, W, Ht, cx, cy, H, info)` returns `{ dur, stillT, frame(t, k, fade) }` and draws on a full-page canvas.
- Under Reduce Motion the game shows the scene at `stillT` and gently cross-fades it to the scene a little later. Choose a `stillT` where the scene is full and pretty, not empty or a smear.

## Budgets
- **`build` + `defs`:** under about 300 ms for the whole pack. Skins unpack silently (no "Unpacking…" message), so a slow build is a visible hitch.
  - Bake per item lazily on first use instead (for example from `preview` or the first draw).
  - Pre-warm in idle time if you like.
  - Report the per-item first-use cost; keep each under about 150 ms.
- **Per redraw:** at most about 15 ms for a 19-tile board, 30 ms for 31 tiles. Reuse cached images; don't re-encode PNGs per draw.
- **File size:** about 90 KB or less for the pack. The game is one HTML file of about 1.25 MB. Generate textures procedurally at runtime, never as embedded images.
- **No network or external assets,** except Google Fonts via `fonts`.

## Testing
The dev server is already running at http://localhost:8766. `media-src/shot.js` screenshots the real game in headless Chrome. It waits until the board is ready, emulates Reduce Motion by default, and prints timings.

| What | Command |
|---|---|
| Your skin | `node media-src/shot.js out.png --medium skin:<k> --q "base=<k>:<id>&found=5&sel=4" --clip tray` |
| The old look, for before/after | `node media-src/shot.js out.png --medium _stub --q "pieces=x&base=<k>:<id>" --clip tray` (the test stub medium with no pieces worn) |

More options:
- **Mixes:** `base=` takes any item, including medium pieces, e.g. `base=walls:brick,palette:pencil,tray:md-felt,finish:md-riso`.
- **Board state:** `--hash big-abcde`, `--hash ring-abcde`, `&rot=1`, `&rules=blind,fog,glass`, `&gone=1`, `&found=12&sel=6`.
- **Display:** `--scale 2`, `--dark`, `--w 390 --h 844 --scale 2` (phone), `&panel=1 --clip panel` (the Style panel), `&party=1 --clip page` (the celebration, as a still under Reduce Motion), `--motion`.

The title line reports build, redraw and count-change times. Your pack loads from `skins-src/<k>.js` while it isn't inlined. Several agents are rendering at once, so timings are noisy; re-run before worrying.

Checklist, for every item:
1. Before vs after on Slate with the classic palette.
2. On a light tray (`tray:graph`), and on a medium tray.
3. With the Pencil Box palette and with a pastel palette (`palette:opal`).
4. With a medium's finish (e.g. `finish:md-watercolour`) and, for letters and counts, a medium's tiles.
5. Big board, ring, `rot=1`, phone, dark mode.
6. The rules, `gone=1`, `found=12&sel=6`.
7. Panel previews.
8. Parties only: the still frame and a few `--motion` frames.

## Rules
- **Where to write:** only `skins-src/<k>.js`. Use your scratch dir, `/private/tmp/claude-502/s/915955043182/scratchpad/skins/<k>/`, for renders and experiments.
- **What not to touch:** `hexalexagon.html` and other agents' files. Don't use the built-in browser pane.
- **If the hooks block a good result,** say so in your report rather than editing the game.

## Report
For each item:
- the real-world reference and the physical model you used;
- what gave the old one away, and what you changed;
- its first-use cost.

Then:
- the pack's build time and per-redraw time;
- the file size;
- the mixes or cases that look weak;
- anything in the hooks that was awkward.
