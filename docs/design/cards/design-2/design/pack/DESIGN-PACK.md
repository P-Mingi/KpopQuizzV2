# D2: the booster pack and the pack opening

Designer D2, KpopCards DESIGN-2, 10 Dec 2026. Reference screen 390 x 844. Everything below is built and running in `design/pack/index.html`.

**Run it.** Serve the workspace root (`W/`) over http (ES modules), then open `design/pack/index.html`.

| URL | What it does |
|---|---|
| `?scenario=everyday` | Pick a scenario: `everyday`, `holo`, `era`, `gold`, `fullart`, `golden`, `open5`. The panel ("Scenes" tab on a phone, left column on a desktop) does the same. |
| `&autoplay=1` | Hands-free play, for capture. `&pace=0` swipes the instant a card can go, to measure animation time alone. |
| `?view=lobby` | The lobby with the hand of waiting packs. `&stock=5&golden=3` sets the stock and the Golden pack's place in line. |
| `?cards=B` (default), `?cards=A`, `?cards=kit` | Picks the card module. **Direction B ships, so B is the default since round 2.** It falls back to `kit-adapter.js` if the file is missing. |
| `&rm=1` | Reduced motion. The panel has a checkbox, and the OS setting is honoured too. |
| `&ui=0` | Hides the panel. |

**Inputs.** Sound is off by default; the speaker button turns it on. Hold to speed up: the button, or the F key. Reveal all: the button, or Escape. Enter or Space taps.

**Files.**

| File | Role |
|---|---|
| `pack.js`, `pack.css` | The booster: its builder, generated masks, 3D, tear and light. |
| `opening.js`, `opening.css` | The opening flow. |
| `engine.js` | Scaled clock, jumpable steps, Web Animations registry, spring easings. |
| `fx.js` | One particle canvas. |
| `audio.js` | WebAudio cues and haptics. |
| `gems.js` | The six gems as geometry, plus odds and edition colours. |
| `lobby.js`, `lobby.css` | The hand of waiting packs. |
| `app.js` | Scenarios, panel, autoplay, card-module loading. |
| `kit-adapter.js` | The card contract over today's kit cards. |
| `compare.html` | The before and after page. |
| `pack-lab.html` | Single-pack product shots. |
| `tools/` | `capture.mjs` (key frames, clock frozen at named events), `record.mjs` (clips), `perf.mjs` (`--phase tear`, `fullart`, or `run --scenario X` for a whole opening with its long frames named by event), `verify.mjs` (round 2: the face check, below), `revealall.mjs`, `serve.mjs`. |

---

## Round 2 (after C1's review, 10 Dec 2026)

C1 kept the Golden pack and the pacing. C1 said the regular pack still read as generated and that some reveal effects crossed faces. All ten "Fixes for D2" are applied in C1's order. On top of them come the collecting line (C1 §5 item 1), the Golden pack made visible in the lobby, and cards B as the default. **Where this section and the round 1 sections below disagree, this section is current.** The round 1 shots and clips are kept in `shots/round1/` and `clips/round1/`.

### R2.1 The two hard rules

**Fix 1. No particle on a face, at any frame of any scenario.**
- **Emitters moved to the card's edge.** `fx.js` gains `edgePoint`, `burstRect(rect, n)` (sparks born on the card perimeter, flying outward) and `glintsRing(rect, n, {pad})` (glints in a ring outside the card).
  - Every edition burst uses them: Stage 14, Holo ring 22, Era 36, Gold 60 plus a ring of 30, Full Art 56, the charge ring 10, Reveal all and the Open 5 best card. Shatter shards also start on the edge.
  - The confetti cannons fire from the two bottom corners, nearly vertical (±0.08 rad, spread .22), so confetti stays below and beside the card.
- **A keep-out mask as the guarantee.** Each frame, the opening hands the particle canvas the live rect of every face on screen: the top card's lift (tremble, camera and drag included), each tray thumbnail, the summary fan, the Open 5 grid and top row. The canvas erases those rects (`destination-out`) after drawing. For a Full Art the column above the card is also kept clear, for the typed name.
  - The rect is the face minus a 2 to 3 % frame band, so a glint may touch the frame, never the photo.
- **Checked by `tools/verify.mjs`.** It plays the scenario hands-free and freezes the clock every 150 ms. It waits two frames so the canvas and the masks are from the same frame, then reads every canvas pixel (alpha > 8) inside every visible face. Results are in R2.6.

**Fix 2. Shatter cracks.** The crack paths start at the four corners and the edge midpoints. They stop outside the face ellipse (centre 50, 52; radii 34 x 38 in the card's 100 x 155 box). See `shots/everyday-06-copy-cracks.png`.

### R2.2 The reveal moments

**Fix 3. The flash is a bloom under the card.**
- The `.flash` layer now sits after the room and before the camera, so it is under every card.
- It is a radial gradient centred on the card: clear out to 38 % of the card width, warm `rgba(255,236,204,.6)` at the card edge (56 % of its height), `.22` at 38vmax, 0 at 70vmax.
- Peaks: Gold .8 over 420 ms, Full Art 1.0 over 560 ms, Reveal all and Open 5 .7. Because the centre is clear, the card stays the brightest object in every frame (`shots/seq-gold-150ms.jpg`, `seq-fullart-150ms.jpg`).

**Fix 4. The Spotlight world.**
- It fades out over 200 ms at the start of the fling.
- **The shade is .6** at the centre (.74 at 70 %, .92 at the corners).
- **Only the backdrop is used, never the skin.** The world is drawn from the left and right 22 % strips of the photo's top 55 %, mirrored into a 24 x 38 field at saturation .7, upscaled to 120 x 190, and shown at scale 1.6. It reads as a dark stage colour with no face in it.
- **The start-up is spread over frames.** Rays at +30 ms, beams at +60 ms, dim and camera at +90 ms, so the hit frame stays light.

### R2.3 The regular pack (fixes 5 to 8, plus the coordinator's notes)

The goal: **one focal point, a printed hierarchy, K-pop at a glance.**
- **The focal point is the silver "BV1" stage.** A **Lightstick Sea** rises from it: concert seats as rows of lightstick dots, with one beam of foil dots lit from the stage. You read the code first, then the crowd, then the wordmark. See `shots/pack-before-after.png` for today, round 1 and round 2.

**Fix 5. "BV1" foil.**
- **The base is neutral silver:** a repeating gradient `#8E96A3 #B9C0CA #E9EDF2 #A3AAB5 #D6DBE2 #E9EDF2 #98A0AC #C9CFD7` (112°, period 120 cqw).
- **The diffraction is a 60 %-wide band.** It is rainbow on its two flanks (pink, amber, mint | blue, violet, pink at .45 to .55) and has a clear middle. It moves with the specular band (`-0.78 W · lx`), so colour appears only beside the highlight.
- **The specular band is 20 % wide** with a white core.
- At rest the code reads silver, and the colour arrives only where the light is.

**Fix 6. The Lightstick Sea** replaces the outline card hand. It is generated once per pack size (`seaDots` in `pack.js`).

| Parameter | Value |
|---|---|
| Stage point | (0.5 W, 0.705 H), just above "BV1" |
| Rows | arcs of radius 0.085 W to 1.32 W, every 0.034 W; every 9th row is skipped as an aisle; y squashed to .92 (seen from the floor) |
| Dot size | `W × (0.020 − 0.008 × min(1, r / 1.25 W))`, so the near rows are bigger; spacing along a row is 2.35 dots, offset per row |
| Extent | from 23.5 % of the height down to the stage |
| Foil dots | the first 3 rows, plus every dot inside **one beam** (axis −103°, half-width 9.5°), fading toward the top |
| Tone dots | all the others, in the colourway's light ink `--dot` (`#7891FA` on cobalt), alpha falling with height and row, with seeded dim and bright seats (seed 21) so it reads as a crowd, not a halftone |
| Beam cone | a soft tone gradient (.55 → .22 → 0) under the foil dots |

**Fix 7. The body as metallised film.**
- **Graded ink:** a radial grade `#2338C4` → `#1A2B9A` → `#0F1C70` toward the crimps, plus a vertical edge darkening.
- **One broad sheen** at white .07 to .09, and grain at .3.
- **The silhouette pinches 3 % toward each crimp** (a Gaussian profile over about 6 % of the height, sampled every 0.8 %).
- **The gem monogram (spot gloss) is invisible at rest.** Its band opacity is `max(0, 1.3 g − .15)`, so it shows only under a raking light.

| Colourway | Body | Mid | Edge | Dots |
|---|---|---|---|---|
| All idols (ships) | `#2338C4` | `#1A2B9A` | `#0F1C70` | `#7891FA` |
| Girl groups | `#DC4656` | `#AE2E43` | `#6E1328` | `#F7A1AB` |
| Boy groups | `#13785F` | `#0D5A48` | `#063429` | `#4FB898` |
| Soloists | `#EFE8DC` | `#DCD1BF` | `#B4A78F` | `#C9BBA2` |

**Fix 8. Labels.**
- **Front, three labels:** the wordmark; "Series 1 · All idols"; the "5 PHOTOCARDS" sticker, which keeps the mascot. The tear band, "Photocard pack", the gem key and the front small print are gone. The notch marks stay.
- **The back seam** (`backPrint`) carries everything else: "1 of 6 editions" with the six gems and their "1 in N", the small print (the Golden pack adds "Card 5 is Holo or better"), and the lot line "BV1 · SERIES 1 · LOT 2612 · A". See `shots/pack-before-after.png`, fourth pack.

**The Golden pack** keeps its round 1 material: pearl foil, a black obi, the Holo star. The same label clean-up applies, and the dimmed gem key is kept as its guarantee.

### R2.4 The opening copy and the collecting line

**Fix 9.** "Gold guarantee reset" is removed from the summary.

**The collecting line (C1 §5 item 1).** Every Holo, Era, Gold and Full Art reveal shows where the card sits in its idol's set, under the rarity chip and "1 in N cards". For example, a ladder of six gems followed by "Felix · 3 of 6 editions".
- **The ladder:**
  - It comes from B's `ladderEl(owned, {name, size, theme: 'dark'})`, **feature-detected**. The current edition is ringed (class `d2-cur` on `.lg-{R}`).
  - Without `ladderEl` (kit, or an older module), a text and gem fallback from `gems.js` says the same thing.
- **Where it shows:** in the reveal line, and under the summary headline for a single pack and for Open 5.
- **The data:**
  - It is based on the cards already owned in the scenario data (`OWNED` in `app.js`): Winter C U, Miyeon C, Felix C U, Hyunjin C U R, Yeji C U R, Bang Chan C U R SR.
  - The edition just pulled is added.
  - Felix's Holo therefore reads 3 of 6, Yeji's Gold 4 of 6, and Bang Chan's Full Art 5 of 6.
- **Duplicate counts removed:** the round 1 rank pips and the summary rank chip are dropped. They said "X of 6" a second time.

### R2.5 The lobby and fix 10

**The Golden pack in the lobby hand** (`shots/lobby-stack.png`, `lobby-golden-next.png`).
- When it is later in line, it **stands apart on the right** of the hand: 92 % size, turned 5°, above the fan, tagged "Golden · 3rd in line". The regular packs fan to its left (124 px wide, 22 px apart).
- When it is next, it becomes the front pack, tagged "Golden · next", and the button reads "Open the golden pack".

**Fix 10. Faces built ahead, then the clips re-recorded with B.**
- **Prebuild during the stage.** While the pack waits on the stage, one card per idle slice (`requestIdleCallback`) builds its pile front, its tray thumbnail and its summary fan card. They are held hidden in `.prebuilt`. Anything not done yet is finished at `tear:start`, and the tray and the summary reuse these elements.
- **Pre-raster before the moments.**
  - Fronts are lit at mount.
  - The pile is pre-painted for two frames at opacity .01, then set back to 0. Holding it at .01 through the tear cost about 16 fps at 4x: 43 against 60, measured A/B.
  - The Spotlight world is mounted at .01 during the charge.
- **The summary is built over several frames.** The top and the fan come first, the fan cards arrive 55 ms apart, and the lower half follows 40 ms later.
- **Result:** whole openings at 4x CPU and dpr 2 have **no frame over 100 ms** in Everyday or Full Art. Gold had one frame just over 100 ms, at the pile, in one of three runs. Details are in R2.7.

### R2.6 Verification (cards B)

**Faces.** `verify.mjs`, a frame every 150 ms of the opening clock:

| Scenario | Frames | Frames with a face on screen | Frames with particle pixels on a face |
|---|---|---|---|
| Gold (dpr 2) | 90 | 72 | **0** |
| Full Art (dpr 2) | 105 | 88 | **0** |
| Everyday | 66 | 48 | **0** |
| Holo · Era · Golden pack | 68 · 78 · 70 | | **0** |
| Open 5 | 49 | | **0** |
| Gold, reduced motion | | | **0** (no particles at all) |

**Flash.** Over the sampled frames, the flash layer peaks at .8 for Gold and .9 for Full Art. It is under the card, with a clear centre. The sequence sheets show no frame where the card is washed out: `shots/seq-gold-150ms.jpg` and `seq-fullart-150ms.jpg`, every 150 ms at 390 x 844, dpr 2.

**Gestures**, with real mouse input (`d2work/gest.mjs`, `real.mjs`, `drag.mjs`):

| Path | Gestures | Notes |
|---|---|---|
| Everyday | **7** | swipe, 5 taps, Done; no tap was ignored |
| Gold | **7** | a tap during the Gold dwell is buffered and flings after it |
| Full Art | **7** | same as Gold |
| Reveal all | **2** | Reveal all, Done |
| Open 5 | **2** | a tap on the packs, Done |

Also checked:
- Hold to speed up runs at ×3.
- Open another, Done to lobby, and lobby to opening all work.
- An edge swipe (within 20 px) is ignored.
- A drag fling works, and a short drag springs back.

**Timings** (pace 0, cards B) are unchanged from round 1:

| Scenario | Tear start → summary | → buttons |
|---|---|---|
| Everyday | 5.6 s | 6.4 s |
| Gold | 8.0 s | 8.8 s |
| Full Art | 9.5 s | 10.4 s |
| Open 5 | tear → summary 4.6 s | |

### R2.7 Performance (cards B, 390 x 844, dpr 2, CPU ×4, final code)

Measured with headless Chromium on a 2-core VM, load average 1.3 to 1.9 (software compositing, a pessimistic proxy).

| Measure | Round 2 | Round 1 |
|---|---|---|
| **Tear**, `shoot.mjs --cpu 4 --fps 3000` | **58.4 / 59.9 / 60.4 fps**, worst frame 20 to 100 ms | |
| **Tear**, `perf.mjs` | **60.3 / 59.9 / 59.6 fps**, worst 17 to 33 ms, 0 to 3 frames over 20 ms of 180; particle peak 72 | 59.7 / 60.4 / 60.4 |
| **Full Art moment**, `shoot.mjs --cpu 4 --fps 3000` | **44.4 / 40.5 / 44.9 fps**, worst 67 to 100 ms | 48.7 / 53.9 / 51.7 |
| **Full Art moment**, `perf.mjs` | **40.2 to 47.9 fps** over 12 runs (median 43.5), worst 67 to 133 ms (one run at 133), 30 to 43 frames over 20 ms; particle peak 175 of 260 | 50.3 / 51.1 |
| Whole opening, Everyday | 53.7 fps, worst 83 ms, 0 over 100 | |
| Whole opening, Gold | 52.0 / 52.1 / 52.9 fps, worst 67 to 100 ms; one run had one frame just over 100 ms (the pile) | |
| Whole opening, Full Art | 46.6 / 47.3 fps, worst 83 to 100 ms, 0 over 100 | |

**Why the Full Art moment is lower than in round 1.** Measured A/B, same minute:
- **Fronts lit at mount** (fix 10) cost about 7 fps: 42 with against 49 without. B's lit Full Art face is a 3D layer stack, and lighting it at mount keeps it composited through the charge, the flip and the hit.
  - The alternatives were measured too. Lighting it at "shown" puts its first raster on the line: one frame of 100 to 133 ms. Lighting it after the hit puts it in the Spotlight: 150 to 183 ms.
  - I kept the mount. A GPU compositor on a phone does not pay the per-frame cost, while the raster spike costs the same everywhere.
- **The face masks** cost about 3 to 5 fps (42 with against 44 to 47 without). The mask reads each face's rect every frame.
  - The port should compute those rects from the transforms it already knows (card spring, tremble, camera), not read them back.
- The tear is unchanged at about 60 fps, after the pile fix above.

### R2.8 Clips (cards B, 390 x 844, H.264, 30 fps, autoplay)

| Clip | Length | Shows |
|---|---|---|
| `clips/everyday.mp4` | 12.2 s | an everyday pack |
| `clips/fullart.mp4` | 18.1 s | Full Art, with the Era before it |
| `clips/gold.mp4` (new) | 15.9 s | Gold, "Your first Gold", the ladder |

### R2.9 Shots (all new, 390 x 844 at dpr 2 unless named)

| Group | Files |
|---|---|
| Pack | `pack-regular-front`, `-tilt-a`, `-tilt-b`; `pack-golden-front`, `-tilt-a`, `-tilt-b` |
| Before and after | `pack-before-after.png` (1560 x 660 at dpr 2): today, round 1, round 2, round 2 back seam, Golden pack |
| Lobby | `lobby-stack.png` (Golden aside, 3rd in line); `lobby-golden-next.png` |
| Everyday (10) | `everyday-01-stage` to `10-summary`; `06-copy-cracks` shows the corner cracks |
| Full Art (12) | `fullart-01-leak-tell` to `12-summary`; `10-line-ladder-stamp` shows the collecting line; `11-world-leaves` shows the 200 ms fade at the fling |
| Gold | `gold-01-charge`, `02-hit`, `03-line-ladder`, `04-summary` |
| Golden · Holo · Era · Open 5 | `golden-*`, `holo-*`, `era-*`, `open5-*` |
| Other states | `reduced-*`, `revealall-gold-*` |
| Sequences | `seq-gold-150ms.jpg`, `seq-fullart-150ms.jpg`: every 150 ms |

### R2.10 Still open after round 2

- **Full Art moment fps** is 40 to 45 at 4x, against about 51 in round 1 (see R2.7). It needs a check on a real mid-range phone.
- **A short dark gap (about 300 to 450 ms) before the Full Art summary.** The world fades at the fling and the summary arrives after the fling.
- **The Reveal all burst** comes from the Gold card's edge and briefly crosses the headline text above it (`revealall-gold-1-moment`). It never reaches a face.
- **At lobby size (124 px) the Lightstick Sea merges into a fine texture.** There, the silver code and the beam carry the pack.
- **The pillow is still drawn, not built** (round 1 gap).

---

## 1. The pack: concept

The pack is printed like a **K-pop album sold as a photocard booster**: one flat ink, one spot foil, one spot gloss, a gloss sticker on the shrink, metallised crimps. The art direction is typographic and asymmetric, built on a left grid at 7.5 % of the width:

- **The hero is the set code "BV1"**, set in Archivo Expanded Black across the foot of the pack and bleeding 3 % off the left edge. It is the only big foil zone, so it is what catches the light.
- **Above it, a tone-on-tone hand of five photocards** is printed in the deeper ink of the colourway. Only the front card's die line, with its four crop marks, is foil. This says "5 photocards" and "printed object" without an idol photo or a logo.
- **The information layer of a real product**:
  - the wordmark, then "Photocard pack";
  - the edition key: the six gems in foil, "1 of 6 editions";
  - "Series 1 · All idols";
  - the small print: "5 photocards, each one of 6 editions. Odds for every edition at bunnyverse.org/kpopcards/odds. Free game, no purchase needed.";
  - a tear band in mono, "BV1 · SERIES 1" and "LOT 2612 · A";
  - small arrow marks at the two notches.
- **The mascot is a round gloss sticker**, "5 PHOTOCARDS / SERIES 1 · BV1", rotated -9°, the kind of hype sticker K-pop albums carry on their shrink-wrap. The rabbit stays small. A giant mascot illustration is TCG Pocket trade dress (R2 §10).
- **A spot-gloss monogram** of the six gems covers the body. It is invisible at rest and lights up line by line where the light grazes it.
- **Colourways = album versions** (R1 §4). One print, four inks:

  | Theme | Ink | Hex |
  |---|---|---|
  | All idols | cobalt | `#2A45D8` |
  | Girl groups | coral | `#E8505B` |
  | Boy groups | pine | `#106B5C` |
  | Soloists | bone | `#EDE6DA`, with dark type |

  The colourway strip was rendered and checked. Only the cobalt ships in the scenarios.

**The R1 §4 tells, one by one:**
- **No gradient body.** The body is a flat ink plus grain.
- **No decorative sparkles.** The gems are information: a printed key and a pattern.
- **No halo ring.** None.
- **Nothing centred.** The type sits on a left grid and the sticker is off-axis.
- **More than one material.** There are five: matte ink, holographic foil, spot gloss, gloss sticker and metallised crimps.
- **An information layer.** Series, set code, count, odds line, lot code, legal line.
- **No UI posing as print.** There is no dashed tear line. The tear is a real notch with ragged film.

Before and after: `shots/pack-before-after.png`.

## 2. Materials and layers (back to front)

All sizes are in units of the face: `cqw` and `cqh` are 1 % of the pack's width and height. The pack ratio is width / height = 0.6. In the opening the pack is 244 x 407 px (`min(244, 62 % of the column, (vh - 380) x 0.6)`); in the lobby it is 140 x 233; in Open 5 it is 63 x 105.

| # | Layer | Paint (static) | Moves by | Regular | Golden |
|---|---|---|---|---|---|
| 1 | Ink body | flat colour + 160 px generated grain tile (canvas noise + fibres) at .55 | nothing | `#2A45D8` | `#E7DCC6` under the pearl foil |
| 2 | Tone-on-tone hand | canvas mask, 5 cards rotated -26° to +16° about one pivot, separated by cut gaps; filled with the deep ink | nothing | `#2035B2` | none |
| 3 | Pearl foil (Golden only) | base repeating gradient `#CDBD9C #EFE7D6 #FFFCF5 #DCCFB4 #F4EEE2 #C9B996 #FAF5EB #DED2BB #FFFFFF #D2C3A5` (period 150 cqw, 115°) + iridescent pastel film `rgba(255,168,204,.42) (255,224,160,.36) (160,240,206,.38) (160,196,255,.42) (214,176,255,.38)` (period 70 cqw, 128°) + a white specular band | translate, px, by tilt (base -0.27 W, film +0.42 W, band -0.72 W), film opacity .5 to .9 by lean | none | whole face |
| 4 | Spot gloss | canvas mask: regular = gem monogram (13.5 % grid), golden = guilloche of concentric arcs; base tone `rgba(10,16,70,.16)` / `rgba(120,92,40,.16)` | a narrow rotated white band (.22 / .55) at -0.72 W, opacity .35 to 1 by lean | monogram | guilloche |
| 5 | Hero ink (Golden only) | canvas image: "BV1" in `#17130D` with a cream hairline `rgba(255,250,236,.75)` under it (a shallow deboss) | nothing | none | yes |
| 6 | Obi band (Golden only) | `#121011` + grain, "GOLDEN PACK" `#EFE3C6`, "Card 5 is Holo or better", "Every 10th pack" | a faint sheen band | none | yes |
| 7 | Ink type | DOM text in `--type` (white / `#17130D`) | nothing | yes | yes |
| 8 | Spot foil (holographic silver) | canvas mask (hero code, gem key, the front card's die line, 2 hairline rules; Golden: the Holo star and the obi rules). Inside: silver base `#70767F #C9CED6 #F4F6F9 #8F96A1 #DADEE5 #FFFFFF #7B828D #BCC2CB #EEF1F4 #737A84 #D4D8DF` (period 140 cqw, 112°), diffraction film `rgba(255,105,170) → (255,206,104) → (128,255,186) → (98,186,255) → (180,132,255)` at .8 (period 56 cqw, 121°), white specular band | base -0.33 W, film +0.48 W, specular -0.78 W; film opacity .42 to .82 by lean. Three layers at three rates is what makes it read as foil and not as a gradient | yes | Holo star + rules |
| 9 | Sticker | inline SVG (gloss paper `#FBFAF7`, ink `#16131C`, mascot PNG), a soft shadow under its edge | a small sharp highlight, 3 x faster than the foil | yes | yes ("GOLDEN PACK") |
| 10 | Pillow | static shading: dark side edges (.44 / .48), pinch shadows under and over the crimps (.34), crease highlights at the 4 crimp corners | a broad soft sheen band (.08 / .17) at -0.54 W | yes | stronger sheen (.12 / .22) |
| 11 | Crimps (top, bottom, 7.2 % each) | crimp ink (`#3A51C9` / `#D9CBAE`) + vertical ridges (white .15 / black .2, period .82 cqw) + brushed metal tile + a seal line | a metal sheen band at -0.66 W | yes | yes |
| 12 | Silhouette | static clip-path: 28 serration teeth (1.25 % deep), two V notches at the tear line (3.2 % W deep), a slight pinch of the film under and over the crimps | nothing | yes | yes |

**3D object.**
- **Layers:** the front, a back (fin seam), two side panels and a floor bounce in the ink colour (static, a cheap reflection).
- **Side panels:** `rotateY(±90°)`, 5.5 % W deep, clipped to a lens so the pack pinches to the crimps.
- **Lean:** `rotateX(-13° × ty) rotateY(19° × tx)`.
- **Float:** 5 px at 1.25 rad/s and 0.6° at 0.97 rad/s. Both are off under reduced motion.
- **Light:** the moving layers follow the light, not the lean. The tilt source drives both, and the lab and lobby can hold a light position for shots (`pack.light(lx, ly)`).

**Fonts** (all local, from `W/context/kit/fonts/`, all **SIL Open Font License 1.1**):
- **Archivo** (variable width): the wordmark at 900 / 125 %, the hero at 900 / expanded, the obi, the Full Art name at 900 / 112 %, the summary headline at 800.
- **DM Sans:** UI, small print, "Photocard pack".
- **Martian Mono:** the tear band, the lot code, the sticker's bottom arc, captions.

## 3. The Golden pack and the lobby hand

**The Golden pack (U1 P8).**
- **Material:** the same print family with the materials inverted. Regular = matte ink with foil zones. Golden = **foil all over (pale champagne pearl) with matte black ink**.
- **Obi:** a black obi band reads "GOLDEN PACK, Card 5 is Holo or better, Every 10th pack".
- **Gem key:** the key prints Standard and Stage at 22 % ink and Holo to Full Art in full ink. The guarantee is said by the key itself.
- **Holo star:** the only foil zone on the pack is **the Holo star**, in the same holographic silver as the regular hero code. The golden chip in the lobby uses the Holo star too.
- **Kept away from the Gold card:** no saturated gold (`#FFC94D`, `#F2B53A`), no crown and no gold metal anywhere. A Golden pack that yields a Holo no longer teaches "gold means Holo".
- **Light:** its mouth light is pearl white (`255,248,236`), and warm only when a Gold is really inside.

**The hand of waiting packs** (`?view=lobby`, `shots/lobby-stack.png`).
- **Layout:** up to 5 real packs. The next pack stands in front with a "Next" tag. The others fan out behind it to the right in opening order: +46 px, -6 px and +2.2° each, scale -3 % each.
- **The Golden pack waits in its place in line**, with a "Golden · 3rd in line" tag, its pearl strip and black obi visible.
- **Under the hand:** five dots, the golden one ringed, then the chip "Golden pack in 3 · its card 5 is Holo or better" with the Holo star. The primary button becomes "Open the golden pack" when it is next.
- **Interaction:** the pointer or gyroscope moves the light over the hand, so the foils catch it as you move. A tap on the hand opens the next pack, so packs are never chosen out of order. Today's rule is "the 10th pack opened is golden", which would make a free pick lie. See proposal P1 for a hand you can pick from.

## 4. The opening

**Global rules (kept from v7):**
- only `transform` and `opacity` animate;
- no blend mode anywhere, on the pack or on the cards;
- one particle canvas at 1 canvas px per CSS px, at most 260 alive (`MAX_P`), motes included;
- a scaled clock (Hold x3, a 0.3 particle slow motion in the Gold and Full Art charge);
- a tap runs `jump()`: pending steps run in order, finite animations finish, physics sims end.

**What changed against v7:**
- The cards are revealed **in ascending rarity**.
- The tells are **truthful and layered** (§6).
- The NEW mark is **tiered**.
- **Rare copies are kept.**
- Holo and up get **a rarity line**.
- The summary follows **U1 W1**.
- The Full Art gets **the Spotlight world**: the card's own photo, blurred, continues past the card under stage beams, with **concert confetti cannons**.
- Gold and Full Art get **a light-through-the-edge flare** as the card passes edge-on.

**Easings.** Springs are CSS `linear()` curves sampled from a damped spring of ratio ζ, written `spring(ζ)`. The named curves:

| Name | Curve |
|---|---|
| EXPO_OUT | `cubic-bezier(.16,1,.3,1)` |
| EXPO_IN | `cubic-bezier(.7,0,.84,0)` |
| EASE | `cubic-bezier(.2,.8,.2,1)` |
| INOUT | `cubic-bezier(.65,0,.35,1)` |
| FLING | `cubic-bezier(.25,.6,.5,1)` |
| PRESS | `cubic-bezier(.55,0,.9,.45)` |
| OVERSHOOT | `cubic-bezier(.25,1.1,.3,1.35)` |

### 4.1 Stage and tear

| Element | Rule |
|---|---|
| Room | A product studio, not a violet club. The base is a radial `#1D1B23 → #121117 → #09080C → #060508` centred on the pack. A conic key light from above, `rgba(255,240,222,.05–.10)`, masked to fade. A floor line at the pack foot + 30 px. 20 motes. Two tone layers cross-fade the edition colour, a warm layer (Gold) and a dim layer (Gold and Full Art). |
| Arrival | First pack: rise 26 px + fade, 620 · EXPO_OUT. Open another: drop from -0.9 vh, rotated -9°, EXPO_IN to 62 %, squash `scale(1.04,.95)`, then `spring(.45)`. Over 900 ms, with a thump, 18 dust and vibrate `[10]` at 560. |
| Swipe tear | Starts after 8 px with `|dx| > .9 |dy|`. A vertical move over 14 px cancels it. A start within 20 px of either screen edge is ignored (iOS back swipe). Progress = `p0 + dir·dx / (.82·packW)`, and it only grows. It completes at p ≥ .985, or on release with p ≥ .5 and v ≥ .25 px/ms (auto-finish in 160 ms). A slower release leaves the tear open, with the hint "Keep tearing, or tap to finish". |
| Tap / Enter / Space | Auto-tear over `max(160, (1 - p) · 480)` ms, cubic in-out. |
| Press and hold | After 240 ms still, the tear runs at `.75 + .9p` per second. |
| Tear line | A **ragged** line at 11.4 % of the height, 48 segments with ±0.55 % fibre jitter, identical on every pack. 16 strips peel: `l = clamp((16p - k) / 2.4)`, `e = smoothstep(l)`, `far = clamp((16p - k - 2.4) / 7)`, then `translate(-dir·e·far·4 px, -e·H·(.016 + .022·far)) rotateX(38e°) rotate(-dir·(2.5e + 6far)°)`. The torn edge shows **the white core of the film**: a ragged band revealed by two opposite translations, with no width animation. A glow and sparks follow the tear front (at most 2 per frame). Vibrate `[5]` every eighth. |

### 4.2 Light flood and handoff (t = 0 when the tear completes)

| t (ms) | What | Duration · easing |
|---|---|---|
| 0 | Pop + vibrate `[16]` (`[16,40,22]` with the tell). The flap flies: v = (dir·230, -600) px/s × 0.9 to 1.12, gravity 2300, spin dir·320 °/s, rotateX to 64°, fading from .30 s, gone at .72 s | physics |
| 0 | The mouth beam (`--lc` light): opacity 0 → 1 (28 %) → 0, scale (.4, .15) → (1, 1) → (1.05, 1.08) | 1250 · EXPO_OUT |
| 0 | Bloom: scale .25 → 1.35, opacity .95 → 0 | 950 · EXPO_OUT |
| 0 | Rays (sprite): white .42 / 1000, or warm .9 / 1500 when the pack holds a Gold or better | EASE |
| 0 | Sparks: 30 (46 with the tell) from the mouth. Camera shake 3.5 px (5 px) | 220 |
| 120 | Three of the module's own card backs rise out of the mouth by .52 H | 620 · spring(.62) |
| 380 | **Full Art only:** the warm light ripples into a spectrum (prism rays .75 / 1400, 26 prismatic glints, a 3-note chime) | |
| 480 | Handoff: the pile FLIPs from the rising backs to the centre (stagger 18 ms). The pack falls away: `translate(dir·14 px, .5 vh) rotate(dir·9°) scale(.88)`, opacity 0 | 640 · spring(.62) / 640 · EXPO_IN |
| 780 | Stack tell: the foil edges of the Holo-or-better cards fade in under the pile, and a sweep runs along each (90 ms apart) | 300 / 900 · INOUT |
| 960 | Card 1 starts | |

### 4.3 One card, one moment

All times are in ms from the moment a card becomes the top card. "Shown" means the card can be swiped. A tap after "shown" moves on after the dwell. From Era up, a tap during the moment only finishes it (v7).

| Edition | Charge (the back) | Flip | Hit (the face is seen) | Line and New | Shown · dwell |
|---|---|---|---|---|---|
| **Standard** | none | 0 → 320 · spring(.7) | 160: the room takes the grey tone (.25), 1 note (A6), 6 dust, no haptic | 240: a subdued grey edition chip; a small outline "New" chip pops (300 · spring(.45)) with a tick. No stamp | 470 · 120 |
| **Stage** | none | 0 → 360 · spring(.7) | 180: **two mint stage beams** swing in from above the screen (−30° → −14° → −8°, 900 · EXPO_OUT), 14 mint sparks fall, 2 notes, vibrate `[8]` | 260: the same as Standard, with a mint gem | 550 · 120 |
| **Holo** | 0 → 140: lift −6 px, scale 1.015 · EXPO_OUT | 120 → 560 · spring(.62) | 340: **a clear flash on the card** (white .85 → 0, 340 · ease-out), a light sweep across the face (760 · INOUT), 22 lens glints, 3 notes + shimmer, vibrate `[12]` | 420: **rarity line** (Holo chip filled in its colour, rank pips 3 of 6, "1 in 10 cards"), then the "first" line if true. 540: **NEW ink stamp**, pressed: scale 1.5 → .96 → 1 at −10°, 340 · PRESS, then spring, a soft thock at +200, vibrate `[10]` | 700 · 150 |
| **Era** | 0 → 420: **the back's edge glows violet** (0 → 1, 300 · EXPO_OUT), the room turns violet (.55), a wobbling lift (−14 px −1.6° 1.03 → −16 px 1.2° 1.04), a rising hum, vibrate `[10,40,10]` | 420 → 980 · spring(.55), lift to −26 px, scale 1.1, then settle (820 · spring(.5)) | 700: a violet ring (scale .55 → 1.8, 760 · EXPO_OUT), card flash .6, sweep, 36 sparks, 4 notes + shimmer + low pad, vibrate `[16,40,16]` | 780: line "Era · 4 of 6 · 1 in 22 cards" + the first line. 900: stamp | 1250 · 400 |
| **Gold** | 0 → 950: the **camera moves in** (y + 10 px, scale 1.05, 1350 · INOUT); the room dims (.5) and warms (.55); the back's edge pulses warm (.6/.3/.85/.5/1); the back **trembles** (26 keyframes, .4 → 3 px, −10 px lift); 10 warm glints rise; a hum; vibrate `[8,70,8,70,8,70,8]`; particles in slow motion ×.3 from 590 | 950 → 1950, **slow through the edge**: 0 → 70° (22 %, ease-in), 70 → 108° (to 62 %, linear), 108 → 180° · OVERSHOOT. **Edge light** at 1280: a vertical slit of warm light flares from the card's edge (scaleX 1 → 5 → 26, 420 · EXPO_OUT) | 1650: slow motion off, **one flash** (.45, 380), shake 5 px / 260, warm rays held (.85, 700 · EXPO_OUT), 60 sparks + 30 glints, **fanfare**, vibrate `[30,40,60]`, the camera returns (1100 · INOUT), dim → .32, sweep (900, +300) | 2070: line "Gold · 5 of 6 · 1 in 83 cards", 220 ms later "Your first Gold". 2550: stamp | 2717 · 650 |
| **Full Art** | 0 → 1150: the room goes dark (.86); the camera moves in further (y + 18 px, scale 1.085); the back's **spectral edge** (pink, gold, mint, blue around a white rim); a harder tremble (to 3.4 px); prism rays at .25; a hum; vibrate `[10,60,…,10]`. The Spotlight world is mounted invisible | 1150 → 2050: 0 → 70° (20 %), → 108° (50 %), → 180° · OVERSHOOT. Edge light at 1375 | 1672: **the Spotlight**: the world fades in (650 · EASE; the card's photo blurred, past the card, drifting 24 px over 9 s, two stage beams swinging); one flash (.6, 520); shake 7 px / 320; boom + fanfare + crowd swell; 56 prismatic sparks; **confetti cannons** from both lower corners at +140 (2 × 44 paper strips, vibrate `[20]`); prism rays held at .55 (28 s per turn); camera home (1200) | 2122: **the name types in** above the card (70 ms per letter, each 420 · spring(.5) from y + 26 px, scale .5, a type tick each), then "Stray Kids · Full Art". 3052: line "Full Art · 6 of 6 · 1 in 333 cards" + "Your first Full Art" on a soft dark plate (legible over the confetti). 3552: stamp | 3733 · 900 |

**Escalation (U1 4.2).** Shown at 470 / 550 / 700 / 1250 / 2717 / 3733 ms: each step is at least 15 % longer than the one before. Light, sound and haptics rise strictly with the edition. Standard and Stage are told apart by a cue (the beams), not by time.

**Copies (U1 P5)** go through `copyFate(card)`:

| Copy | What happens |
|---|---|
| Standard and Stage | **Shatter.** A crack overlay (90 ms), a white flash (.85, 110), a pop (scale 1.03 → .985 → 1). Then the card hides and 24 shards (on the canvas) burst out and home into the shard counter, in the **colours of the card's own photo** (a 2 x 2 sample taken when the face mounts) plus white. Each lands with a glass ping and a counter bump; the last one shows the toast "Spare worth +1 shard". |
| Holo and Era, first spare | **Kept.** The line reads "Spare kept · x2 · worth 5 shards". |
| Holo and Era, later copies | Shatter. |
| Gold and Full Art | **Never shatter**, whatever the count. |

**Swipe away.**
- The card follows the finger: `translate(dx, .55dy) rotate(.06dx, ±22°)`, and the face leans with the drag.
- **Fling:** a distance over .28 × the card width, or a speed over .45 px/ms with a distance over 24 px. The card flies off over 420 ms · FLING with a whoosh and vibrate `[5]`. Otherwise it springs back (460 · spring(.45)).
- It lands in the 36 px tray.
- The next card starts 240 ms later (420 after a shatter). The pile moves up one place (480 · spring(.5), stagger 35).

### 4.4 Summary (U1 W1)

- **Headline.** For Holo and up it names the best card: an edition chip filled in its colour (e.g. "Gold"), then "Yeji, ITZY" (Archivo 800, 22 px). Under it: "Your first Gold · 1 in 83 cards". Below Holo it gives counts: "4 new cards for your binder" and "Best this time: Stage".
- **The fan.**
  - Cards are 104 px; the best card is held up at 137 px (+32 %), lifted 26 px, under a spotlight cone with a floor pool.
  - The others sit at ±4.5° per step.
  - There is a sweep on the best card from Holo up, and faint rays for Gold and Full Art.
  - Each card has a chip under it: "New", "x2 spare" (kept) or "x2".
  - U1 asked for 124 px with ×1.22; at 390 px that clips the outer cards, so I used 104 / 137.
- **Chips.** "(gem) Gold 5 of 6 · 3 new · 1 spare kept · +1 shard".
- **Progress chips**, 40 px, tappable: "ITZY 4 of 31 (+1)", "Gold row 1 of 5 (+1)".
- **Share this card** (44 px), Gold and Full Art only.
- **Buttons.** "Open another (3)" is the primary (warm white `#F4F1EA` on `#121016`, 54 px) and takes focus. "Done" sits next to it.
- **Quiet line**, Gold and Full Art only: "Gold guarantee reset: a Gold within 30 packs".
- **Timing.** Summary fade 200 ms. The fan cards rise 700 · spring(.55), stagger 55 ms. The texts and buttons come in from 380 ms. The buttons are live (focused) at 820 ms, inside U1's 1.0 s.

**Reveal all.**
- **Where it sits:** top right, always visible, 44 px tall.
- **What it does:** it lands on the summary at once.
- **With a Gold or Full Art in the pack:** that card is held up with its headline and line, and **its moment plays there in 1.4 s**: a flash (.35), rays, a 50-spark burst, the motif and fanfare, the haptic, and confetti for a Full Art (`shots/revealall-gold-*`).

**Hold to speed up.** The button sits bottom left (44 px), with pointer capture; the F key works too. It sets the clock to ×3, which also reaches timers, Web Animations and particles.

### 4.5 Open 5

1. Five 63 px packs stand in a shallow arc. **One swipe across the row** tears each pack as the finger crosses its centre (± 20 px): its flap flies, its beam lights, 12 sparks. A tap tears them all, 110 ms apart.
2. 25 cards deal face down into a 5 x 5 grid (560 · spring(.62), stagger 26 ms).
3. They turn **in ascending rarity** (45 ms apart, 420 · spring(.62)). Holo and up glow in their colour and throw glints.
4. If the best card is Gold or Full Art, it gets a **1.2 s event**: the others dim to .4, a 560 ms tremble, a flip (620 · spring(.5)), a flash .35, rays, 70 sparks, fanfare.
5. The summary (U1 P3):
   - the headline names the best card;
   - a **top row** with the Era-and-up cards (at most 3, 100 px; one alone at 140 px);
   - the tally "1 Gold · 2 Era · 4 Holo · 18 more";
   - a 6-column grid of the rest at 48 px;
   - the line "16 new · +10 shards from copies · 5 packs";
   - the buttons "Open 5 more" and "Done".

### 4.6 Reduced motion (the system setting, the `rm` class, or `?rm=1`)

These follow v7 §8, plus U1's rules:

| Normal | Reduced |
|---|---|
| Particles | none: the canvas is off |
| Float, tilt, parallax, motes, foil drift | off: the light is held at its rest position |
| The tear | any gesture completes it |
| Flap, beam, bloom, rays, shake | none |
| The pack | fades out over 200 ms |
| The pile | fades in over 200 ms |
| The notch tell | shown still |
| The charge, Era and up | **a still pause** (420 / 950 / 1150 ms of SPEC, the hum still plays) with the edition-coloured edge faded in over 200 ms |
| The room tint | static, per edition |
| The flip | a 200 ms cross-fade of back and face |
| The rarity line, rank and first line | shown at once |
| Flashes | none |
| The Spotlight world | fades in (200), and the name appears whole |
| The stamp | fades in |
| Fling and shatter | fades; the shard counter updates at once |
| The summary | cards fade in at their places |

Shots: `shots/reduced-*`.

## 5. Timelines per scenario (measured)

Measured with the instant player (`&pace=0`): the swipe and each card swipe happen the moment they are allowed. This is the animation time alone.

| Scenario | Tear (swipe) | Tear done → card 1 | Cards shown at (ms) | Tear start → summary | → buttons live | Extra vs everyday |
|---|---|---|---|---|---|---|
| Everyday (C C C U U) | 467 | 966 | 484 483 483 550 567 | **5.6 s** | 6.4 s | |
| Holo (… R) | 467 | 967 | … 700 | 5.7 s | 6.6 s | +0.1 s |
| Golden pack (… R) | 467 | 967 | … 700 | 5.8 s | 6.6 s | +0.2 s |
| Era (… R, SR) | 466 | 983 | … 700, 1250 | 6.5 s | 7.4 s | +0.9 s |
| Gold (… R, UR) | 467 | 967 | … 700, 2717 | 8.0 s | 8.8 s | **+2.4 s** (R1 budget: at most +3 s) |
| Full Art (… SR, L) | 467 | 966 | … 1250, 3733 | 9.5 s | 10.4 s | **+3.9 s** (R1 budget: at most +5 s) |
| Open 5 (25 cards, one Gold) | | | | tear → summary 4.7 s | 5.6 s | U1: at most 6 s |

- **Brisk player.** With the autoplay's viewing pace (C .26 s, U .30, R .65, SR .85, UR 1.2, L 1.7 s after "shown", plus a 140 ms swipe), an everyday pack plays in 11.6 s from load and a Full Art pack in 17.8 s. That is the length of the two clips.
- **Hold ×3.** Divide the animation times by 3: an everyday pack runs in about 2 s.

## 6. The tells and their truth rules

**Rule:** a tell may turn out better than promised, never worse. No tell is shown that the contents do not justify, and there is no near-miss. Every tell is either an exact statement or a lower bound.

| # | Tell | When | Truth |
|---|---|---|---|
| T1 | **Light leaking through the two notches and along the seam**, warm, pulsing (.3 ↔ .95 over 2.4 s); hint "Something shines inside"; vibrate `[12,80,12]` | the pack holds a Gold or a Full Art (about 7 % of packs) | lower bound: "Gold or better". A Full Art shows the same warm leak, so it stays a surprise |
| T2 | **The colour of the mouth light** | neutral (`255,242,228`) up to Era; warm for Gold; warm, then **turning prismatic** at +380 ms for a Full Art | the only promotion: it goes up only when the contents are higher |
| T3 | **The order** | always ascending | true by construction: if card 1 is Holo, every card is Holo or better |
| T4 | **Foil edges under the pile**: one silver edge per card of Holo or better, visible before the first flip | every pack with a Holo or better (about 58 %) | lower bound: the same silver for Holo through Full Art, so it counts, it does not tell which |
| T5 | **The back glows in its edition colour** during the charge (violet, warm, spectral), with a longer charge for higher editions | Era and up | exact, and it opens a 0.4 to 1.2 s suspense window |
| T6 | **The room takes the edition colour** | at the flip (Standard to Holo), at the start of the charge (Era and up) | exact |

The Golden pack's pearl light is an identity, not a rarity tell. The mouth light turns warm only when a Gold is really inside.

## 7. Sound and haptics

- **Sound** is synthesized with WebAudio (`audio.js`): no audio files and no copied sounds.
  - It is **off by default**. The speaker button creates the AudioContext on its own tap (a user gesture).
  - The chain: master gain .8 → compressor (-16 dB, 4:1) → output. A send goes to a generated 1.6 s noise-decay convolver (wet .3).
  - The motif is our own **"lightstick" motif** on D major pentatonic.
- **Haptics** use `navigator.vibrate` (Android Chrome; iOS ignores it). They have their own switch in the panel. Every cue has a visual twin, so sound off is a full experience.

| Cue | Recipe | Haptic | Visual twin |
|---|---|---|---|
| Foil crinkle (tear, streaming) | looping noise → HP 900 → BP (Q .8) at 1800 + 2600·v Hz, gain .04 + .26·v; plus **crackle grains** (5.2 → 3 kHz, 12 to 24 ms) every 70 − 50·v ms | `[5]` per eighth | the strips, the tear glow, the sparks |
| Pop (tear done) | noise HP 4.2 → 2.6 kHz 90 ms + sine 150 → 52 Hz 180 ms; with T1, a D6 + A6 chime | `[16]` / `[16,40,22]` | flap, beam, bloom |
| Flick (each flip) | noise BP 3.6 → 2.4 kHz, 30 ms | | the flip |
| Motif per edition | Standard A6 · Stage F♯6 A6 · Holo D6 F♯6 A6 + 6 shimmer pings · Era A5 D6 F♯6 A6 + pings + low saw pad · Gold G5 B5 D6 G6 (a key change) + pad · Full Art D5 F♯5 A5 D6 F♯6 A6 + pad. Notes 70 ms apart (85 for Full Art), the last one long, through the reverb | Stage `[8]`, Holo `[12]`, Era `[16,40,16]`, Gold `[30,40,60]`, Full Art `[30,40,30,40,140]` | dust, beams, flash, ring, rays |
| Hum (charge, Era and up) | saw 110 → 260 Hz (Era), 80 → 420 (Gold), 60 → 520 (Full Art), LP 300 → 2200 Hz, tremolo 6 → 15 or 20 Hz | Era `[10,40,10]`, Gold `[8,70,8,70,8,70,8]`, Full Art `[10,60,10,60,10,60,10,60,10]` | edge glow, tremble |
| Fanfare (Gold, Full Art) | brass: 2 saws ±8 ct → LP 500 → 3000 → 1200 Hz; four rising notes then a held chord (1.3 s Gold, 1.8 s Full Art) | | rays, burst |
| Boom + crowd (Full Art) | sine 64 → 36 Hz 1.1 s + LP noise; a stadium roar: BP noise at 900 Hz swelling .45 s, falling over 2.6 s | | flash, confetti |
| Cannon (confetti) | LP noise 1.2 kHz → 200 + sine 110 → 50 | `[20]` | confetti |
| Type tick (name) · thock (stamp) · tick (small New) | triangle 1.25 to 1.5 kHz 30 ms · sine 190 → 70 Hz + click · triangle 2.4 kHz 30 ms | stamp `[10]` | letters, stamp, chip |
| Crack + glass (shatter) | noise BP 5.2 → 1.7 kHz 140 ms + 3 pings · sine 2.6 to 4.2 kHz 110 ms per 3 shards | `[6,30,6]` | crack, shards, counter bump |
| Whoosh (fling) · thump (pack lands) | noise BP 380 → 1.4 to 2.8 kHz 320 ms, pitched by speed · sine 120 → 48 Hz + LP noise | `[5]` · `[10]` | the card flies, the dust |

## 8. Gesture count

| Scenario | Gestures | Limit (U1 4.2) |
|---|---|---|
| One pack (any edition) | tear 1 + 5 cards + Done or Open another = **7** | 7 |
| One pack with Reveal all | Reveal all + Done = **2** (the tear is optional) | |
| Era and up | a tap during the moment only finishes it and is not counted. A player who waits needs none extra | |
| Open 5 | one swipe or tap across the packs + Done = **2** (+1 optional tap to skip the turn) | 3 |
| Lobby | tap the hand or "Open a pack" = 1 | |

A tap works wherever a swipe does: tear = tap, card away = tap, the five packs = tap. A swipe that starts within 20 px of the screen edge is ignored. The pile stays at least 51 px from the edges at 390 px.

## 9. Performance

**Method.**
- `node tools/shoot.mjs --cpu 4 --fps 3000` (the workspace tool) and `tools/perf.mjs` (the same, plus frames over 20 ms and the particle peak).
- 390 x 844 at dpr 2, headless Chromium (software compositing: a pessimistic proxy, not a device).
- **The machine has 2 cores, shared with the two card designers' captures (load average 2.2 to 4.8).** Single runs swing ±50 % when they overlap, so I report runs taken at the lower load, 3 each.

| Phase | Final (3 runs, dpr 2, CPU ×4) | Before my fixes | Particle peak |
|---|---|---|---|
| **Tear** (a finger tearing slowly for 3 s: 16 strips, the face foils moving, sparks) | **59.7 / 60.4 / 60.4 fps**, worst frame 33 ms, 1 frame over 20 ms out of 182 | 30 fps | 71 |
| **Full Art moment** (3 s from the start of its charge: charge, edge light, hit, flash, confetti, Spotlight world, typed name) | **48.7 / 53.9 / 51.7 fps**, worst frame 67 to 83 ms (the hit frame), 21 to 26 frames over 20 ms out of about 153 | 14 to 21 fps | **175** (limit 260) |

**What fixed it.**
1. **Small moving layers.**
   - The foil and pearl layers went from 300 % x 200 % of the pack to 200 % x 150 %, with patterns repeating in `cqw` and offsets in px.
   - Every highlight became a **narrow rotated band** (30 to 40 % wide) instead of a full-size layer with a thin stripe.
   - The 16 flap strips no longer carry a promoted crimp sheen.
2. **No mask and no clip-path on a rotating layer.** The god rays and the Spotlight stage beams are now **canvas sprites painted once**, then rotated as plain images. A masked rotating 150vmax layer cost the Full Art moment about 25 fps.
3. **The Spotlight world mounts invisibly during the charge**, with a pre-blurred 120 x 190 bitmap and a translate drift instead of a scale animation. Its first raster no longer lands on the hit frame: the worst frame went from 150 ms to 67 to 83 ms.
4. **Finished animations commit their end state and release their layer** (`commitStyles` + `cancel`). The camera is no longer permanently promoted. At most 3 full-screen layers move at once: the world, the rays, the canvas.

**Rule notes.**
- There is **no blend mode** anywhere (pack, cards, opening). The foils are alpha layers.
- CSS variables are used per frame only by the card module's own tilt, which feeds transforms. The room tone colour (`--tc`), the ring colour and the slit colour are set **once per card** (one paint), then only opacity animates.
- The particle canvas runs at 1 px per CSS px.
- **To do in the port:** profile the hit frame on a mid Android phone (Galaxy A-series) with remote DevTools. Target 60 fps with no frame over 20 ms outside the hit.

## 10. Accessibility

- **Screen reader:** each hit sets the aria-live text: "Gold, 5 of 6, Yeji, ITZY, new, Your first Gold".
- **Focus:** it goes to "Open another" on the summary.
- **Keyboard:** Enter / Space tap, Escape is Reveal all, and the F key held is Hold to speed up.
- **Flashes:** at most one per moment (Holo is a card-sized flash; Gold .45, Full Art .6 and the Reveal all moment .35 are full-screen), never more than 3 a second, never saturated red.
- **Controls:** every control is at least 44 px, outside the card.
- **Contrast:** the rarity line sits on a dark plate in the bright Gold and Full Art scenes.
- **Sound and haptics** are never the only signal (§7).

## 11. Proposals (need new data or a server rule; not built as facts)

- **P1. The Golden pack as a stock item** (server rule).
  - **Today:** the 10th pack *opened* is golden, so the hand must open in order.
  - **Proposal:** the server marks the pack golden when it is *granted* to the stock.
  - **Why:** the player can then pick any pack from the hand, like TCG Pocket's fidget choice without its carousel, and keep the Golden pack for later. The hand gets a pick gesture (lift and turn). The rates sheet keeps "Every pack is the same inside".
  - **Needs:** a `golden` flag per stock slot, and a migration of the counter.
- **P2. "First" lines** ("Your first Gold", "New best for Stray Kids", "Your rarest card so far").
  - Client only: snapshot the owned map before `applyResult` (U1 P2). No new data.
- **P3. Progress chips** ("ITZY 4 of 31 (+1)", "Gold row 1 of 5 (+1)").
  - Client only, from the catalogue counts per group and per edition.
  - They are mocked in the prototype.
- **P4. The lot code** "LOT 2612 · A" on the pack.
  - Cosmetic only: a date plus a letter per stock slot. It must never vary with the contents.
- **P5. Colourways per theme** (All idols cobalt, Girl groups coral, Boy groups pine, Soloists bone).
  - The daily group pack uses the bone ink with the group name as plain text: never a logo.
  - Needs `theme → ink` in the pack look.
- **P6. Share image** for Gold and Full Art. The button is placed; the image content is U1 #16. Needs the share endpoint.
- **P7. (Owner decision) Keep the name "Golden pack"?** Its material is now champagne pearl, deliberately not gold metal. The name can stay; "Pearl pack" would be stricter. I did not change it.
- **P8. (Optional, R2 9.3) Encore pack.** All five cards Holo or better at a published rate. The ascending order already makes it announce itself honestly (card 1 is Holo). Needs a server rule and an odds line. Not built.

## 12. What a worker must port

### `components/cards/reveal-steps.ts`

- **`StepRunner` gets a scaled clock.** Either a rAF clock (`engine.js` `K`, `later`, `Seq`) or re-scheduling on a speed change, so Hold ×3 and the ×.3 particle slow motion reach every pending step. `finish()` must also end physics sims and call `finishAnimations`.
- **`DWELL_LOW_MS / DWELL_HIGH_MS` become a dwell per edition:** `{C:120, U:120, R:150, SR:400, UR:650, L:900}`. `leaveWait` keeps its signature.
- **New:**
  - `revealOrder(cards)`: a stable ascending sort by `RARITIES` index, keeping draw order within a rarity.
  - `copyFate(card) → 'new' | 'keep' | 'shatter'`: Standard and Stage copies shatter; Holo and Era keep the first spare (copies ≤ 2); Gold and Full Art always keep.
  - `tapAdvances(r) = !isEraOrBetter(r)`.
- **`spotlightIndex`** stays (the summary uses the last card of the ascending order).
- **`FADE_MS`** stays 200.
- **`SWEEP_MS`** becomes per edition: R 760, SR 820, UR 900, L 1000.
- **`finishAnimations`** stays. Also commit and cancel finished fill-forward animations (`engine.js` `A()`).

### `lib/cards/opening-plan.ts`

- `REVEAL` becomes the `SPEC` table of `opening.js`: `{charge, flip, hit, shown, dwell}` per edition (§4.3), plus the Gold and Full Art flip keyframes (70° / 108° at 22–62 % and 20–50 %) and the edge-light time (`charge + flip × mid − 90`).
- `warnLevel` becomes the tell set:
  - `leak = best ≥ UR`;
  - `light = UR or L ? warm : golden ? pearl : neutral`;
  - `prism = best === L` at +380 ms;
  - `edges = count(R and up)`;
  - `backTell = r ≥ SR`.
- `VIBE` per §7. `SoundCue` gains `crinkle{v}`, `pop{tell}`, `flick`, `sparkle{r}`, `hum{r,ms}`, `fanfare{r}`, `boom`, `crowd`, `cannon`, `thock`, `tick`, `type`, `crack`, `glass`, `whoosh{v}`, `land`.
- `openingSizes`:
  - pack = `min(244, 62 % col, (svh − 380) × .6)`, ratio .6;
  - card = `min(287, 74 % col, (svh − 400) × .647)`;
  - card top = `max(100, 15.2 % svh)`;
  - line at card bottom + 26.

### `components/cards/pack-opening.tsx`

Keep the props and the server contract (`cards`, `golden`, `fullArtOdds`, `onClose`, demo, panoramas). Split it:

| Component | What it ports |
|---|---|
| `Pack3D` | `pack.js` + `pack.css`: the face markup, the canvas masks (`packMasks`, cached per size), the ragged `RAG` tear line, the strips and rim, `pose`, `light`, `flap`, `mouth`, `leak`, `emerge`. `PackFace`, `GOLD_COLORS` and `DEFAULT_LOOK` go away: `look.golden` becomes `kind: 'golden'`, and the theme picks the ink. |
| `OpeningRoom` | `.room` layers, the tone cross-fade, warm, dim, the world. |
| `CardPile` | the `pileT(d)` offsets (1.4·d px, 8·d px, ±0.9·d°, 1 − .011·d), the foil-edge stack tell, drag and fling, tray. |
| `useEditionMoment(card)` | `playCard`, `hit` and `spotlight` from `opening.js`, timed by the plan. |
| `EditionLine` | the chip filled in the edition colour, rank pips, "1 in N cards", the first line, New after it. |
| `NewMark` | the tiered chip (Standard, Stage) or stamp (Holo and up). |
| `ShardBurst` | `shatter`, with photo-sampled shard colours. |
| `SummaryW1` | the headline naming the best card, the fan, chips, progress, share, the quiet line, and the Reveal all moment. |
| `MultiOpen` | the swipe across five packs, the deal, the ascending turn, the best-card event, the top row + tally + grid summary. |
| `SkipControl` | unchanged from v7. |

Also:
- **`fx.ts`:** add `glint` (the lens sprite: core + two hairline rays, not a 4-point star), `paper` (confetti with flutter) and `home` (shards). Keep 260 and 1 px per px. Add the sprite cache for rays and beams (`raySprite`, `beamSprite`).
- **`opening-output.ts`:** the streaming crinkle (`tearStart`, `tearMove(v)`, `tearStop`) is the only stateful cue.
- **CSS:**
  - New: `styles/cards/cards-pack.css` (from `pack.css`) and `cards-opening.css` (from `opening.css`).
  - Keep the `kco-` prefix for the infinite loops (`d2-spin` → `kco-spin`).
  - The test "only transform and opacity animate" still holds.
- **The lobby** (`lobby-view.tsx`): replace the pack and the stack with `PackHand` (`lobby.js`). Use the Holo star on the golden chip (U1 P8).

## 13. With the card directions

- **The opening uses only the contract:** `cardEl`, `cardBackEl`, `setLight`, `ready` and `setAssetBase`. It draws its own tells (the edge light, the stack foil edges) and its own stamp, so no direction has to implement `tell`.
- **Both D1-A ("Photocard Atelier") and D1-B ("Collector Foil") already plug in as they are** (`?cards=A`, `?cards=B`; checked on the Gold scenario).
- **The kit adapter** wraps `cardFace(look 'v7')`, `cardBack` and `setTilt`. It forces the contract's exact height, `round(w / 0.6472)`, and injects `kit.css`.

## 14. Known gaps

- **The pillow is drawn, not built.** The front is a flat plane with shading, a sheen and tapered sides. At strong tilt it reads as a thick printed card more than a puffy foil bag, and there is no crinkle that moves.
- **The Spotlight world is a blurred photo.** In some frames it reads as a soft pink haze rather than "the scene continues".
- **The lobby hand cannot be picked from** under today's rule (P1).
- **The perf numbers come from a contended software renderer.**

## 15. Shots and clips, round 1 (now in `shots/round1/` and `clips/round1/`; the round 2 set is in R2.9)

| Group | Files |
|---|---|
| Pack | `pack-regular-front`, `pack-regular-tilt-a` (tilted right, light upper left), `pack-regular-tilt-b` (tilted left, light lower right), and the same three for `pack-golden-*` |
| Before and after | `pack-before-after.png` (1280 x 640 at dpr 2) |
| Lobby | `lobby-stack.png` |
| Everyday (10 frames) | `everyday-01-stage` to `10-summary`: stage, tear, flood, emerge, standard, copy shards, stage beams, last card, summary in, summary |
| Full Art (11 frames) | `fullart-01-leak-tell` to `11-summary`: leak tell, tear, prismatic flood, edge glints, Era, charge, edge light, hit, Spotlight, line and stamp, summary |
| Gold, Golden pack, Holo, Era, Open 5 | `gold-*`, `golden-*`, `holo-*`, `era-*`, `open5-*` |
| Other states | `reduced-*`, `revealall-gold-*`, `desktop-*` (1440 x 900) |
| Clips | `clips/everyday.mp4` (12.0 s) and `clips/fullart.mp4` (18.4 s): recordVideo at 390 x 844, H.264, 30 fps, autoplay |

**Photo credits** (Wikimedia Commons; also on the prototype's panel):
- Bang Chan: K-POPIT 케이팝잇 (CC BY 4.0)
- Yeji: 티비텐 TV10 (CC BY 4.0)
- Felix: TV10, youtube.com/@_TV10 (CC BY 4.0)
- Miyeon: K-POPIT 케이팝잇 (CC BY 4.0)
- Hyunjin: 티비텐 (CC BY 3.0)
- Winter: K-POPIT 케이팝잇 (CC BY 4.0)
