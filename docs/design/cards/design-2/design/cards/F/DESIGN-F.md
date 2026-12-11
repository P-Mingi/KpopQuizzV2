# F: the final card module

F is direction B "Collector Foil" (Round 2) with direction A's Holo and Era, as the owner picked them. It has one ES module, `cards.js`, with the same CONTRACT.md exports as B: `DIRECTION` (`id: 'F'`), `setAssetBase`, `cardEl`, `cardBackEl`, `setLight`, `attachTilt`, `ready` and `ladderEl`, plus `LABEL`, `RATE`, `EDITION`, `RARITIES`, `GEM` and `GEM_NEW`. The options are the same as B's: `w`, `live`, `owned`, `isNew`, `blend` and `gemSet`.

| From B | From A |
|---|---|
| Standard, Stage, Gold, Full Art (with Round 2's aura, beam and flares), the back, the missing ghost, the type block, the gems and the `?gem=new` ingot, `ladderEl`, the light model and the lean | **Holo (R):** the Light Ocean film on a chrome board. **Era (SR):** the pearl lenticular two-ink poster with the photo year. Both keep A's rest look, materials, colours, patterns, seeds and motion formulas. The face coverage the owner approved is unchanged: the dots on Felix and the ridges over Hyunjin. |

The Holo and Era are rewritten inside this module, so there is no import from A. A's dot generator and its two-ink bake keep A's random seeds (1080 and 1090), so every dot and every grain lands where A drew it.

## Coherence changes, all of them

1. **Type block.** The Holo and Era use F's name, gem, edition word and meta line, in the same place and at the same size as the other four editions. A's plate padding is gone. A's colours stay:
   - Holo word and gem: `#86C8FF`; meta: `rgba(226,236,250,.78)`;
   - Era word and gem: `#CDB0FF`; meta: `rgba(238,228,255,.8)`;
   - names: white.

   The Era name is the module's standard name. B's old wide Era type is gone.
2. **Fonts.** KB Archivo and KB Mono, the same files as A's Archivo and Martian Mono, so the year "2024" renders identically. A's Fraunces is not needed.
3. **Card size, corners and lean.** These come from B:
   - size: exactly `w` by `round(w / 0.6472)`;
   - corner radius: 4.8 cqi (A used 5.4);
   - shadow: B's;
   - tilt: `perspective(420cqi)`, 15 degrees by 11 degrees (A used 270cqi, 12 by 9 degrees).
4. **Light model.**
   - A set `--lx`, `--ly` and `--lo` on the card and let every child inherit them. F registers them as non-inherited and writes them only on the moving layers (`kb-mv`).
   - Every A layer that reads the light got `kb-mv`: the two colour photos, the year, the rainbow bands, the hot spots, the streak and the light column.
   - The formulas are A's, unchanged.
5. **Holo stacking, flattened for speed (same pixels).**
   - In A, the wash and the dot film moved inside the rounded photo window, and the board dots sat in a nested ring mask. Each of those was one more render pass per frame on the live card.
   - In F, the wash and the film sit in an unclipped box at the window's place:
     - the wash's mask is the window's rounded rectangle (SVG) intersected with A's face-safe ellipse;
     - the film's dot bitmap is erased outside the rounded corners.
   - The board dots are drawn on the frame ring only (erased inside the window). The mirror streak runs on the board, under the window, so it needs no mask.
   - Result:
     - **live Holo, before:** 45.7 fps;
     - **live Holo, after:** 59.0 fps;
     - **difference from A:** with the lean off and the type hidden, mean pixel difference 0.3 to 0.4 out of 255, only on the window edge antialiasing and the card corners.
6. **Binder and small sizes.** A's binder layouts are kept and mapped onto F's size bands (≤ 286, ≤ 149, ≤ 80 and ≤ 50 px; A's 62 px band was ≤ 84):

   | Width band | Navy plate height | Year position | Other |
   |---|---|---|---|
   | ≤ 286 px | 36 cqi | bottom 42 cqi | |
   | ≤ 149 px | 36.5 cqi | bottom 44 cqi, size 34 cqi | no ridges or light column; frozen band at .42 and 1; pearl keyline at least 1 px |
   | ≤ 80 px | 43 cqi | bottom 54 cqi, size 28 cqi | violet plate 56 cqi |
   | ≤ 50 px | 40 cqi | no year | |

7. **Era violet plate, 150 to 286 px only.** F's name is the module's name: 13.2 cqi for a short name, against A's 10.4. In this band its top sits 2 cqi higher than A's name did. The plate's ink stops are therefore raised 3 cqi (`.93` at 32 cqi, `.6` at 39 cqi, clear at 47 cqi). Below 150 px and from 287 px up the plate is exactly A's. Measured on Felix as an Era (a white shirt under the name), the worst name contrast went from 3.3:1 to 6.5:1.
8. **Ghost.** F's ghost on every edition:
   - the "Missing" chip in the plate;
   - the photo at `grayscale(1) brightness(.75)`, which also applies to the baked two-ink photo;
   - the diagonal hatch.

   A's layer dimming is added: film and wash at .4, the hot spots and the Era colour photos hidden.
9. **The one blend layer.**
   - A's colour-dodge on the dot film, on a live Holo only (`kb-blend`). `opts.blend: false` is the fallback (plain alpha).
   - Grid cards never blend.
   - The opening builds its cards with `live: false`, so it never blends either.
10. **Ladder strip.** The Holo and Era gems take A's ice blue `#86C8FF` and lilac `#CDB0FF`.
11. **Full Art gem in the binder (a B fix).** Round 2's 2.5 cqi inner card had moved the Full Art gem 1 to 3.7 px off its row between 36 and 105 px. The type block is now offset by that inset. All six gems line up to 0.0 px at 36, 62, 95, 105, 150 and 360 px, and to 0.1 px at 287 px.
12. **Removed.** B's Lightstick Sea Holo, the etched-ink Era, their textures, the SVG duotone filter and the `--face` and `--subj` mask variables.

## The photo year (Era)

The Era poster prints the year the photo was taken.

- **In the product:** the year of `cards_photos.event_date`; without one, the group's debut year.
- **In the module (`eraYear`):**
  1. `card.photo_year` (photos.json)
  2. the year of `card.event_date` (an ISO string or a Date)
  3. `card.debutYear`
  4. the debut table
  5. none: no year is drawn.

The meta line keeps "group · debut year" as on every edition. The contract test confirms `event_date: '2023-05-01'` gives 2023, and no date gives the debut year 2018.

## Measurements

**Owner pick vs F** (`shots/owner-pick-vs-F-360.png`). A and F at 360 px render in separate pages, at rest and under the same light.

| Edition | Mean pixel difference from A (out of 255) | Where the differences are |
|---|---|---|
| Holo | 0.34 at rest, 0.44 lit | window edges and card corners only |
| Era | 0.12 | card corners (radius) only |

These figures are measured with the lean off and the type hidden.

**Blur test, 95 px** (`shots/same-photo-95-blur-felix-winter.png`). Standard B, Stage B, Holo A and Gold B of Felix, plus the Era A of Hyunjin, are shown sharp, blurred 2 px, and blurred and shuffled. The same is done with Winter, and for the full ladders. They sort at a glance:

| Edition | How it reads when blurred |
|---|---|
| Standard | ivory paper |
| Stage | dark steel with a mint slanted plate |
| Holo | bright silver frame, rainbow on the photo, flat navy plate |
| Gold | gold frame |
| Era | the only violet card, with the year |
| Full Art | the only rainbow rim |

**Legibility on Winter** (px; worst-5% text contrast, Holo / Era). Every size meets U1 section 4.1.

| Card | Name | Edition word | Gem | Meta | Name contrast | Word contrast | Gem contrast | Meta contrast |
|---|---|---|---|---|---|---|---|---|
| 62 | 9 | (hidden) | 15 | (hidden) | 15.4 / 17.7 | | 11.0 / 10.5 | |
| 95 | 11.0 | 9.5 | 14 | (hidden) | 16.8 / 13.2 | 10.5 / 9.6 | 10.2 / 9.4 | |
| 150 | 18.3 | 10.5 | 14 | 9.5 | 15.1 / 10.0 | 10.1 / 9.4 | 10.0 / 9.4 | 9.7 / 9.6 |
| 287 | 35.0 | 14.3 | 20.1 | 11.2 | 15.3 / 11.2 | 10.2 / 9.4 | 10.1 / 9.4 | 9.8 / 9.7 |
| 360 | 43.9 | 18 | 25.2 | 14.0 | 15.4 / 11.4 | 10.2 / 9.4 | 10.1 / 9.4 | 9.8 / 9.7 |

On Felix, the hardest Era case, the worst figure is the name at 150 px: 6.5:1.

**Performance** (`tools/shoot.mjs ... --cpu 4 --fps 3000`, 390 x 844, median of 5 runs, load 0.8 to 1.9):

| Case | dpr 1 | dpr 2 |
|---|---|---|
| Live Holo, colour-dodge on | 59.0 fps (57.2 to 59.7) | 58.4 (57.0 to 60.0) |
| Live Holo, blend off (fallback) | 60.2 (58.8 to 60.3) | |
| Live Era | 60.2 (60.1 to 60.4) | 60.2 (60.2 to 60.3) |
| Binder | 60.3 (60.2 to 60.4), worst frame 16.8 ms | 60.4 |

- **Binder trace:** no paint, raster or compositor draw in any frame. Every frame's main-frame update aborts with nothing to commit, so the binder costs nothing per frame.
- **Era two-ink bake:** about 115 to 140 ms per photo, 280 to 350 ms at 4x throttle. It runs once per photo per session and is cached.

**Opening** (`design/pack`, `?cards=F`, now the default):

- The Holo and Era scenarios play with no errors. Their reveal events (`card`, `hit`, `line`, `stamp`, `shown`) fire in the same order as with B.
- `shots/opening-holo-reveal-B-vs-F.png` and `shots/opening-era-reveal-B-vs-F.png` show the same 8 frames with B and with F. There is no regression: the line, the ladder strip, the stamp and the summary all sit as before.
- The three clips are re-recorded with F, and B's are kept in `pack/clips/B/`.

**Contract** (inline test):

- all exports are present;
- every edition at 36, 62, 95, 105, 150, 287, 360 and 420 px, and the back, is exactly `w` by `round(w / 0.6472)`;
- `kb-blend` is set on a live Holo and not with `blend: false`;
- the ghost is marked;
- `attachTilt` returns a cleanup;
- the ladder reads "Felix · 2 of 6 editions".

## What a porting worker must know

- **The Era bake needs the photo same-origin or served with CORS.** It reads the pixels on a canvas. Otherwise the card keeps the CSS-filter look (`.er-css`), which is close but flatter. Check that the storage bucket answers with `Access-Control-Allow-Origin`.
- **The bake is a main-thread task of about 120 ms per photo.**
  - The opening builds its cards before the tear, so the bake lands in the stage phase.
  - A binder page with many Era photos bakes each one once.
  - **Proposal:** do the bake in a Worker (OffscreenCanvas), or bake the two-ink image at upload time as a second file. Either removes the task; the second also removes the CORS need.
- **`ready(root)` waits for the bakes.** Await it before a reveal, as the opening does.
- **The Holo dot films are canvas bitmaps** (PNG data URLs), cached per card size, device pixel ratio and focal point. There is one for the window and one for the board ring. A 3 x 3 binder page of Holos with different photos builds 9 window films (small, at 95 to 150 px) and 1 board.
- **`@property --lx/--ly/--lo` are registered as non-inherited, page-wide.** No other module on the same page can rely on inheriting them. That is why A and F were compared in separate pages.
- **The focal point comes from the file name** (`-50-30`), as before. The proposal of a face box per photo from B still stands. It is not applied to the Holo and Era, whose coverage the owner approved as it is.
- **Reduced motion:** with `html.rm` or `prefers-reduced-motion`, there is no tilt and no animation. Every card shows its rest look (the Era at rest shows A's faint interlaced stripes, opacity .14).
- **Player-facing text** is English and contains no em dash, en dash, ellipsis or emoji (scanned).

## Files

- `cards.js`: the module.
- `index.html`: the gallery. Query parameters: `?auto=1`, `?still=1`, `?gem=new`, `?solo=C|U|R|SR|UR|L`, `?view=binder`. It ends with a credits line.
- `shoot-f.mjs`: the screenshot steps (`gallery`, `lights`, `binder`, `silhouette`, `blurtest`, `owner`, `gems`, `sequence`, or `all`).
- `fonts/`, `mascot.png`.
- `shots/`:
  - `gallery-1440x2200.png`, `gallery-full.png`
  - `lights-six-360-four-lights.png`
  - `binder-390x844-dpr2.png`
  - `same-photo-95-blur-felix-winter.png`
  - `owner-pick-vs-F-360.png`
  - `sizes-matrix.png`, `reveal-287.png`, `ghosts-105.png`, `backs.png`
  - `silhouette-sharp.png`, `silhouette-blur2px.png`
  - `gold-gem-crown-vs-ingot.png`
  - `motion-holo-287.png`, `motion-era-287.png`
  - `opening-holo-reveal-B-vs-F.png`, `opening-era-reveal-B-vs-F.png`
- **Outside this folder:**
  - `design/pack/app.js`: accepts F, makes it the default, and adds an F link.
  - `design/pack/tools/record.mjs`: a new `--q` option, for example `--q "cards=F"`.
  - `design/pack/clips/`: the F clips; B's are in `clips/B/`.
