# Direction A: Photocard Atelier

Designer D1-A, KpopCards DESIGN-2, 10 Dec 2026. Module: `cards.js` + `cards.css` (contract of `W/CONTRACT.md`, tested by `tools/contract-test.mjs`). Gallery: `index.html`.

## The concept in 5 lines

1. Every card is a real printed photocard (55 x 85 proportions, 5.4% corner radius), and every edition is a different **print job**: a stock, a process and a finish.
2. The ladder climbs by **material**, never by tint alone: matte paper, then gloss with spot UV, then holo film, then pearl lenticular, then gold foil on an engraved board, then a borderless acrylic prism.
3. Foil never lands on a face: every film, wash, beam and ring is masked by an ellipse built from the focal point in the file name and the measured face box of our photos.
4. Type is set like an album insert: a condensed name, a wide-tracked edition label, a mono catalogue line, the gem always at the same place.
5. Rest pose is designed first (binder, grid: zero cost per frame), and light adds the second act on the one focused card.

---

## Common skeleton

`.pa` (container, exact `w` x `round(w / 0.6472)`) > `.pa-tilt` (lean, live only) > `.pa-face` (clip, 5.4cqi radius) > edition layers > `.pa-plate` (name, gem + edition word, meta) > `.pa-glare`.

- **Light model.** Three variables on the root, `--lx --ly` (-1..1) and `--lo` (0..1), set only by `setLight` (and so by `attachTilt` and `?auto=1`). They feed only `transform` and `opacity`. Grid cards never get them changed, so they cost nothing per frame.
- **Lean.** `perspective(270cqi) rotateY(lx * 12deg) rotateX(ly * -9deg)`, only on `.pa--live` / `.pa--lit` cards. A critically damped spring (k 140) that stops when settled.
- **Glare.** One white radial sprite on a 200% layer, moved at 25% per unit of light, opacity `lo * .55`. Matte uses a warmer, broader sprite.
- **Two speeds.** Every finish pattern moves at about half the speed of its specular, so flat colour reads as a surface.
- **Face-safe mask.** `radial-gradient(ellipse 29k% 26.5k% at fx fy+1%)`, clear inside 72% of that ray, feathered to 100%. k is the edition's zoom (1.04 to 1.30). It was sized from the faces in our six photos (x 33 to 67%, y 13 to 46% of the frame).
- **Textures.** Drawn once on a canvas, cached by size: the Light Ocean dot film (with its face parting baked in), the guilloche, the gold mask, the dust, the paper grain, and the Era duotone (baked per photo, CSS filter fallback if the photo is served without CORS).
- **Reduced motion.** `prefers-reduced-motion` or `html.rm`: no lean, no glint, no idle animation. `attachTilt` returns a no-op. Every card keeps its designed rest pose.

---

## The six editions

Shared photo crop (the silhouette rule): the face measures **0.92 / 1.04 / 1.18 / 1.29** of the card width for Standard / Stage / Holo / Gold (steps of 13, 13 and 9%). The frame and the plate shape change at every step too, so all three variables move.

### Standard: matte art paper

| Layer | What, how | Light | Cost |
|---|---|---|---|
| Paper board | `#F2EDE2` ivory + baked grain tile (160 px canvas, fibres) at .55 | none | static |
| Photo window | inset 4.4cqi, bottom 38cqi (42 under 287 px), 1.2cqi radius, hairline print edge | none | static |
| Satin | one wide white band (alpha .13) | moves 16% | transform |
| Glare | warm broad sprite | 25%, `lo` | transform, opacity |

- **Colours:** ink `#1D1A22`, edition word and gem graphite `#555A69` (5.4:1 on ivory), meta `#53576A`.
- **Silhouette:** a polaroid. Light frame and a light printed band, the only light-bottom card.

### Stage: gloss print, spot UV, lacquer band

| Layer | What, how | Light | Cost |
|---|---|---|---|
| Photo | full bleed, crop 1.04 | none | static |
| Spot UV beams | two fans of stage beams as a conic mask, faint white at rest (.075 at top fading out), face-safe | the gloss band runs inside them, so the beams flash like clear varnish | transform |
| Lacquer band | 37cqi (41 under 287 px) black lacquer `#14161B` to `#050607`, mint rule 0.95cqi `#3FD497` to `#7BF0C0` | none | static |
| Gloss | narrow white specular (core .4) + soft wide sheen, parked in the top-left corner at rest | moves 30% | transform, opacity |

- **Colours:** mint `#4BE3A3` / `#5BEBB0` for gem and word (13:1 on lacquer).
- **Silhouette:** no frame, dark bottom band, a mint line.

### Holo: Light Ocean film on a chrome board (the owner's number one)

The film pattern is ours: rows of **lightstick dots on arcs**, as a crowd seen from the stage. Near rows (bottom) are big and wide apart, far rows small and dense, every other row is offset, 6% are missing, 5% are raised. Near the face, the dots shrink to nothing (a halftone parting), so the film frames the idol instead of stamping a hole.

| Layer | What, how | Light | Cost |
|---|---|---|---|
| Chrome board | 7-stop silver gradient `#F5F8FC` to `#93A3BA`, brushed lines | none | static |
| Board sparkle | the ocean dots (card size) inside the frame ring, white .42 + hot spot | hot spot at 2x | transform (nested masks) |
| Board streak | mirror streak round the ring | moves 34% | transform |
| Photo window | inset 4.6cqi, 2.4cqi radius, crop 1.26 | none | static |
| Wash | rainbow stripes in a 112deg band, face-safe, alpha .20 to .44 | moves 22% | transform, opacity |
| Film | ocean dots (window size, face parting) over: iridescent base (5 pastel stops at .22 to .30), rainbow band (.78 to 1), hot spot (white core + diffraction halo) | band 22%, hot spot 26% | transform, opacity |
| Navy plate | `rgba(9,16,36,.86)` to `.97`, silver hairline | none | static |

- **The one blend layer:** on a live (focused) Holo only, the film is `mix-blend-mode: color-dodge`, so the dots burn bright on dark hair and background. Grid cards keep plain alpha. A/B under the 4x throttle: blend on 51 / 60 / 47 fps, off 60 / 54 / 45 fps, which is within the noise of this shared machine. Fallback: `.pa--lite`.
- **Binder rest:** the dots fall under a pixel, so the frozen band and wash are raised (.46) and carry the colour.
- **Exclusive colours:** the board sparkles silver only. The rainbow stays on the photo, so no rainbow rim.
- **Colours:** ice blue `#86C8FF` for gem and word (10:1 on navy). Spectrum `#FF6FB1 #FFB067 #FFF07A #8CF5A4 #5ED8FF #8D8CFF #E07BFF`.

### Era: pearl lenticular, a two-ink era poster

| Layer | What, how | Light | Cost |
|---|---|---|---|
| Image A (rest) | the photo baked once in two inks: night `#0E0624`, violet `#3E1C8A`, lilac `#8A5CDC`, pearl `#EADEFF`, print curve and 3.5% grain | none | static |
| Year | photo year (fallback debut year) in Archivo 900 at 62% width, 37cqi, pearl gradient `#FFFFFF #EADBFF #D3F2EC #FFD9EC` | fades out as the colour comes in | opacity |
| Image B, interlaced | the colour photo through 0.8cqi stripes | opacity peaks at lx 0.25 | opacity |
| Image B, full | the colour photo | opacity from lx 0.3 | opacity |
| Ridges | lenticular lenses, 1.4cqi period, white .085, dark .11 | none | static |
| Light column | a vertical streak shown through the ridge crests | moves 30% across | transform |
| Violet plate | `rgba(17,7,40,.96)` fading over 44cqi | none | static |
| Pearl keyline | 1cqi pearl ring | none | static |

- **Behaviour:** tilt right and the poster splits into stripes, then flips to full colour, as real lenticular cards do (`shots/light-SR-interlace.png`).
- **Colours:** lilac `#CDB0FF` for gem and word.
- **Silhouette:** the only monochrome card, and it reads rarer than Holo at 105 px.

### Gold: gold foil board, engraved guilloche, lacquer plaque

| Layer | What, how | Light | Cost |
|---|---|---|---|
| Gold board | 11-stop metal ramp `#5A3C08 #B8862A #F6DC92 #FFF6D8 #D2A23F #7A5512 #F4D688 #A87A22` | none | static |
| Guilloche | our own rosette: 44 wavy rings with two harmonics, the phase turning ring by ring, cut dark `rgba(74,48,6,.55)` with a light lip 1 px below | none | static |
| Bevels | chamfered photo window and chamfered plaque, each with a light-to-dark metal bevel | none | static |
| Photo | crop 1.5, chamfered 3.9cqi corners | none | static |
| Mirror sweep | bright band clipped to the metal only (baked mask of the board and the plaque bevel) | moves 32% | transform |
| Plaque | black lacquer `#221A10` to `#070503`, inner hairline `rgba(236,198,108,.42)` | none | static |
| Foil name | gold gradient type `#FFF6D4 #F6D57E #C9962E #F9DF94`; a glint window slides across a white copy of the name (two counter transforms) | glint 40cqi | transform |

- **Small sizes:** the name ink turns solid `#F8DE92` under 150 px, because the gradient fell to 3.8:1 at 62 px. The plaque grows per size class (31 / 35.2 / 37.2 / 41.2cqi).
- **Colours:** gem and word `#F4CD6A`, meta `#D7C08C`.
- **Exclusive colours:** this is the only card with gold metal.

### Full Art: borderless acrylic prism, the spotlight

| Layer (back to front) | What, how | Light | Cost |
|---|---|---|---|
| Photo | full bleed, crop 1.1, idle push-in 1.00 to 1.055 over 9 s (live only) | parallax -2.4% (back plane) | transform |
| Room | radial vignette `rgba(5,3,14,.62)` at the corners: the idol is the brightest plane | none | static |
| Aura | fine rings round the idol (repeating radial, 2.05cqi), face-safe envelope, spectral conic inside | rotates `lx * 70deg + ly * 30deg`, opacity .4 to 1 | transform, opacity |
| Beam | a spotlight cone from above the card, edges split into a spectrum, fading out above the eyes (masked at 27% of height) | swings `lx * -9deg` | transform |
| Dust | 46 soft specks, mostly in the beam | parallax +3.2%, slow drift (live only) | transform |
| Prism leaks | three spectral flares at the edges, like a prism held at the lens | front plane, 4cqi | transform |
| Scrim | `rgba(6,4,12,.93)` over 62cqi | none | static |
| Floating glass | hairline frame with printer's crop marks | front plane, 1.8cqi | transform |
| Acrylic edge | the clear block's rim glows inward, split per side: pink, cyan, gold, violet | none | static |
| Rainbow rim | 1.25cqi spectral ring `#FF5C9E #FFC24B #7CF29A #4FC3FF #A77BFF` | rotates `lx * 90deg` | transform |
| Type | name 12.2cqi; a prism glint (white copy with cyan and pink fringes) | plane +1.2cqi | transform |

- **Exclusive colours:** this is the only card with the rainbow rim.
- **Rate chip:** after the edition word, white `#FFFFFF` on `#16101F` text.

### Missing ghost

The frame, the board and the plate stay in full colour, and the photo turns `grayscale(1) brightness(.75)` under a .28 veil. Finishes drop to .4, and the light layers are hidden. A dashed **Missing** tag sits top left.

- **Deviation from U1:** U1 asks for "Missing" in the plate. I put it in a corner tag so a ghost's plate is identical to an owned card's, and the gems of a binder row keep lining up. It still shows on the face at every size from 95 px.
- **Result:** a missing Gold is an empty gold frame, and a missing Full Art is a grey photo inside a rainbow rim (`shots/binder-390x844-dpr2.png`).

---

## Type

| Role | Font | Settings |
|---|---|---|
| Name | Archivo (variable, SIL OFL 1.1) | 900, width 70% (Gold 76%, Full Art 68%), caps, 10.6cqi; `--nk` shrinks names over 12 characters, never under the px floors |
| Edition word | Archivo | 760, width 116%, tracking .17em (binder .075em), 4.6cqi |
| Catalogue line | Martian Mono (variable, SIL OFL 1.1) | 500, width 82%, tracking .05em, 3.9cqi; full number `BV1-1080` |
| Back | Archivo 800 at 122% (wordmark) and Fraunces 600 (SIL OFL 1.1, already self-hosted by the product) | |

All three fonts are copied into `fonts/` and loaded under private family names (`PA Archivo`, `PA Mono`, `PA Fraunces`).

## Binder layout

- **Page:** a collect-book page on `#1A1622`, 3 x 3 clear pockets of 111 x 163 px holding 95 px cards, 8 to 9 px gaps, and a 30 px foot (count chip, star).
- **Page furniture:** the U1 edition strip on top (six gems with owned / issued), and a pager.
- **Toploaders:** owned Era and up sit in a rigid clear sleeve, lifted 2 px (a static double edge and a highlight tick).
- **Budget:** no blend mode, no variable change, no animation on any grid card. The page measures 0 paints and 0 style recalcs per frame.

## The back

- **Board:** midnight `#2A1F4C` to `#120D24`.
- **Emboss:** the **same Light Ocean dot pattern** blind-embossed tone on tone (a light copy and a dark copy 0.35cqi apart), fading out under the seal.
- **Frame and type:** an ivory double keyline `rgba(240,228,204,.5)`, the Bunnyverse rabbit in a round ivory seal, "Photocard" in Fraunces, KPOPCARDS in wide Archivo, "Bunnyverse series BV1" in mono.
- **Tells:** `tell` lights the edge in the edition's material (silver, violet pearl, gold, spectrum), adds a coloured halo of 5cqi or less and runs a slow glint (transform, 2.6 s). The rainbow tell is used only for a Full Art and the gold tell only for a Gold, so the exclusive colours keep their meaning.

---

## Legibility, measured

- **Tool:** `tools/legibility.mjs`, Chromium at DPR 2, on each edition's own photo **and** on Winter (the lightest photo).
- **Sizes** are computed style.
- **Contrast** is measured from pixels: the median text luminance against the 95th-percentile worst background luminance in the same box, shot with the text hidden. The gem box counts as "text".
- **Result:** every cell passes U1 4.1 (name, edition, gem and group px floors; text 4.5:1, gem 3:1). Raw data: `shots/legibility.json`.

| Width | Edition | Name px | Edition px | Gem px | Group px | Contrast name / edition / group / gem (worst of own photo and Winter) |
|---|---|---|---|---|---|---|
| 36 | Standard | - | - | 10.1 | - | - / - / - / 5.6 |
| 36 | Stage | - | - | 10.1 | - | - / - / - / 12.5 |
| 36 | Holo | - | - | 10.1 | - | - / - / - / 9.3 |
| 36 | Era | - | - | 10.1 | - | - / - / - / 9.6 |
| 36 | Gold | - | - | 10.1 | - | - / - / - / 4.7 |
| 36 | Full Art | - | - | 10.1 | - | - / - / - / 8.9 |
| 62 | Standard | 9 | - | 12 | - | 13.9 / - / - / 5.7 |
| 62 | Stage | 9 | - | 12 | - | 18.6 / - / - / 13.1 |
| 62 | Holo | 9 | - | 12 | - | 15.0 / - / - / 10.1 |
| 62 | Era | 9 | - | 12 | - | 17.7 / - / - / 9.6 |
| 62 | Gold | 9 | - | 12 | - | 4.6 / - / - / 12.8 |
| 62 | Full Art | 9 | - | 12 | - | 8.9 / - / - / 11.8 |
| 95 | Standard | 11.4 | 9.5 | 14 | - | 13.6 / 5.4 / - / 5.5 |
| 95 | Stage | 11.4 | 9.5 | 14 | - | 18.2 / 13.2 / - / 13.1 |
| 95 | Holo | 11.4 | 9.5 | 14 | - | 14.8 / 10.2 / - / 10.1 |
| 95 | Era | 11.4 | 9.5 | 14 | - | 7.2 / 9.5 / - / 9.4 |
| 95 | Gold | 11.4 | 9.5 | 14 | - | 13.5 / 13.6 / - / 12.9 |
| 95 | Full Art | 12.0 | 9.5 | 14 | - | 11.7 / 10.9 / - / 13.7 |
| 105 | Standard | 12.6 | 9.5 | 14.1 | - | 13.5 / 5.4 / - / 5.5 |
| 105 | Stage | 12.6 | 9.5 | 14.1 | - | 18.6 / 13.2 / - / 13.1 |
| 105 | Holo | 12.6 | 9.5 | 14.1 | - | 15.2 / 10.2 / - / 10.2 |
| 105 | Era | 12.6 | 9.5 | 14.1 | - | 9.3 / 9.5 / - / 9.4 |
| 105 | Gold | 12.6 | 9.5 | 14.1 | - | 13.8 / 13.6 / - / 12.9 |
| 105 | Full Art | 13.2 | 9.5 | 14.1 | - | 12.6 / 10.3 / - / 13.9 |
| 150 | Standard | 15.6 | 10.5 | 14 | 9.5 | 13.6 / 5.4 / 5.0 / 5.6 |
| 150 | Stage | 15.6 | 10.5 | 14 | 9.5 | 18.1 / 12.9 / 10.4 / 12.8 |
| 150 | Holo | 15.6 | 10.5 | 14 | 9.5 | 14.3 / 10.0 / 9.5 / 9.9 |
| 150 | Era | 15.6 | 10.5 | 14 | 9.5 | 6.5 / 9.4 / 9.4 / 9.3 |
| 150 | Gold | 15.6 | 10.5 | 14 | 9.5 | 12.6 / 12.8 / 11.2 / 12.7 |
| 150 | Full Art | 17.1 | 10.5 | 14 | 9.5 | 10.2 / 9.8 / 10.8 / 12.3 |
| 287 | Standard | 30.4 | 13.2 | 18.4 | 11.2 | 13.6 / 5.4 / 5.7 / 5.5 |
| 287 | Stage | 30.4 | 13.2 | 18.4 | 11.2 | 18.4 / 13.1 / 10.5 / 13.0 |
| 287 | Holo | 30.4 | 13.2 | 18.4 | 11.2 | 14.6 / 10.1 / 9.5 / 10.1 |
| 287 | Era | 30.4 | 13.2 | 18.4 | 11.2 | 13.4 / 9.4 / 9.4 / 9.4 |
| 287 | Gold | 30.4 | 13.2 | 18.4 | 11.2 | 12.4 / 13.3 / 11.2 / 12.8 |
| 287 | Full Art | 35.0 | 13.2 | 18.4 | 11.2 | 12.7 / 10.9 / 10.9 / 13.8 |
| 360 | Standard | 38.2 | 16.6 | 23 | 14.0 | 13.6 / 5.4 / 5.7 / 5.6 |
| 360 | Stage | 38.2 | 16.6 | 23 | 14.0 | 18.4 / 13.1 / 10.5 / 12.9 |
| 360 | Holo | 38.2 | 16.6 | 23 | 14.0 | 14.6 / 10.1 / 9.5 / 10.1 |
| 360 | Era | 38.2 | 16.6 | 23 | 14.0 | 13.4 / 9.4 / 9.4 / 9.4 |
| 360 | Gold | 38.2 | 16.6 | 23 | 14.0 | 12.7 / 13.0 / 11.2 / 12.8 |
| 360 | Full Art | 43.9 | 16.6 | 23 | 14.0 | 12.6 / 10.9 / 10.9 / 14.0 |

**Silhouette test:** `shots/silhouette-95-sharp-and-blur2.png` shows Felix at 95 px blurred 2 px, sorted at a glance:
- Standard: light frame, light bottom.
- Stage: no frame, black bottom with a mint line.
- Holo: cool silver frame, navy bottom, a rainbow diagonal.
- Gold: thick yellow frame, black plaque, the tightest face.

---

## Performance

Conditions:
- All runs at 390 x 844, DPR 2, 4x CPU throttle, `?auto=1` (light moving every frame).
- Headless Chromium with software GL (SwiftShader), so compositing runs on the CPU too.
- **The box was shared:** the load average was 3.2 to 6.9 during my runs, and the same page gave 12 and 60 fps on back-to-back runs. I report the brief's wall-clock fps **and** a probe that other processes cannot inflate.

**`node tools/shoot.mjs ... ?auto=1 --cpu 4 --fps 3000` (wall clock, three runs each, final code):**

| Case | fps | Earlier, lighter load (before the glint and edge additions) |
|---|---|---|
| (a) one live 360 px Full Art | 41.1, 40.8, 16.3 | 58.3, 58.3 |
| (b) one live 360 px Holo | 26.9, 46.5, 42.6 | 59.7 |
| (c) binder page | 60.2, 60.1, 60.2 | 60.3 |

**`tools/perf.mjs` (Chrome trace, 3 s, renderer main thread):**
- Main-thread ms per frame is **thread time** (`tdur`): it excludes time the thread was descheduled, so other processes on the box cannot inflate it.
- Paint and Layout counts are deterministic.

| Case | Main thread ms / frame (at 4x) | Paints / frame | Layouts / frame | fps, same runs |
|---|---|---|---|---|
| Full Art live | 8.0 to 8.7 | 0 | 0 | 17 to 60 |
| Full Art live, `.pa--lite` | 6.8 to 7.9 | 0.05 | 0 | 38 to 41 |
| Holo live (with the dodge layer) | 5.4 to 6.6 | 0 | 0 | 39 to 60 |
| Stage live | 4.4 to 4.7 | 0 | 0 | 58 to 60 |
| Era live | 3.1 to 4.0 | 0.01 | 0 | 59 |
| Gold live | 3.8 to 4.0 | 0 | 0 | 60 |
| Binder (9 cards, the page's own empty loop) | 0.9 to 1.1 | 0 | 0 (0 style recalcs) | 60 |

**Reading:**
- Every live edition is **composite only**, and grid cards **cost nothing per frame**.
- The main thread stays under 9 ms at 4x, so about 2.2 ms on a real device. The remaining cost is compositing area, and on this box that is CPU fill.
- The Full Art is the heaviest: about 12 promoted layers and 3 masked surfaces. On a phone GPU this is ordinary. On a weak device, `.pa--lite` stops the three rotating layers and the idle animation, and turns the Holo dodge layer back to alpha.
- **A bug the probe caught and I fixed:** the name glint first repainted the Full Art twice per frame (a child moving inside a `background-clip:text` parent, then a copy with its own clipped gradient). It now uses a sibling copy, `inline-block`, with static text shadows.

## What I would do with more time

1. Test on real phones (a Mali-G57 class Android and an older iPhone) and tune `.pa--lite` from that, not from SwiftShader.
2. A **Spotlight** replay for the Full Art card page: the plate and the glass lift off, the beam opens, and the photo pans to the focal point for 5 s (R2 9.1). The layers already exist. It needs a timeline.
3. A per-photo face box (x, y, w, h) instead of one measured average, so the clean zone fits wide shots and group cards exactly.
4. The Era light column is subtle. I would like a second lens pattern for Era of group cards (horizontal ridges).
5. Panorama halves: the film arcs should continue across the 2 or 3 parts (the dots are drawn per card today).
6. A one-time **binder page completion** cascade (R2 9.4): transform only, about 900 ms.

## Proposals that need new data (marked)

- **PROPOSAL, small data:** `photo_year` on the slim card. The Era poster prints the photo's year (the "era"), read from `card.photo_year`. That field exists in `photos.json`, but the brief's face data lists only the debut year. Without it, the module falls back to the debut year, which still reads well but means "since", not "era".
- **PROPOSAL, new asset field:** `face` box per photo (four numbers, made offline once per photo), for an exact face-safe zone (more time, item 3).
- **PROPOSAL, new data:** **print number** per copy ("No. 12", the 12th pull of this card by anyone, U1 #18). It would sit on the catalogue line of Gold and Full Art, set in Martian Mono like a limited print. No caps, never "of 100".
- **PROPOSAL, new data:** a **finish level** per owned copy (R1 #9 Glow-up) would map onto layers that already exist: level 1 turns the glare on in the binder, level 2 the parallax, level 3 the name glint.

## Rules check

- **Original work:** no code or texture from any holo-card project, no Pokemon layout, symbol or word, no group logo.
- **Photos:** only the six photos, credited in the gallery footer.
- **Fonts:** SIL OFL 1.1.
- **Player-facing text:** no em dash, en dash or ellipsis.
- **Exclusive colours:** gold metal only on Gold (and the Gold tell), the rainbow rim only on Full Art (and the Full Art tell).
- **Glow:** at most 4 px outside a card at binder size.

## Files

- `cards.js`, `cards.css`, `fonts/`, `img/mascot.png`: the module.
- `index.html`: the gallery.
  - **Views:** default, `?view=solo&r=L`, `?view=binder`, `?view=sil&blur=2`, `?view=backs`.
  - **Flags:** `?auto=1`, `?still=1`.
- `tools/`:
  - `shots.mjs`: multi-step shots.
  - `legibility.mjs` + `probe.html`: the legibility table.
  - `perf.mjs`: the trace probe.
  - `contract-test.mjs`: contract conformance.
  - `sheet.py`: contact sheets.
- `shots/`:
  - `gallery-1440x2200.png` (lit, auto frame), `gallery-1440x2200-rest.png`, `gallery-fullpage-still.png`
  - `light-<R>-{rest,topleft,centre,bottomright}.png`, `light-SR-interlace.png`, `editions-x-light.png`
  - `binder-390x844-dpr2.png`
  - `silhouette-95-sharp.png`, `silhouette-95-blur2.png`, `silhouette-95-sharp-and-blur2.png`
  - `before-after.png`, `backs.png`, `legibility.json`
