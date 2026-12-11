# KpopCards reel UI kit (U1)

A recreation of the real KpopCards UI for the animation code: DOM builders sized in CSS px, no framework, no network at render time.

- Real product source: `apps/quiz/src/components/cards/*` and `styles/cards/*` (the card, back, lobby, binder, top bar and tab bar). Their CSS values are ported as they are.
- Pack opening source: the owner-validated v7 prototype `pack-opening.html` (the pack, tear, light, room, rays, NEW stamp, tags, hints and summary).

## Files

| File | What it is |
|---|---|
| `kit.css` | All styles, scoped under `.kc`. It imports `fonts.css`. Link only this file. |
| `kit.js` | ES module with the builders (listed below). |
| `fonts.css`, `fonts/` | DM Sans (opsz), Archivo (wdth 62 to 125%) and Martian Mono (wdth 75 to 112.5%), as latin variable woff2 files. |
| `img/mascot.png` | The Bunnyverse rabbit, from the repo's `public/mascot/mascot-default.png`. The card back and the top bar use it. |
| `kit-demo.html`, `kit-demo.png` | A 1080x1920 page showing every component. |
| `shoot.mjs` | `node ui/shoot.mjs` serves the reel folder on 127.0.0.1 and screenshots the page with the preinstalled Chromium. Options: `--page x.html --out y.png --w 1080 --h 1920 --dpr 1 --query "a=b"`. |

**Serving.** Chromium does not load ES modules from `file://`, so serve the `reel/` folder over http (shoot.mjs shows how).

**Photo paths.** Card photos resolve `card.file` against the reel folder, which is the parent of `ui/`. To change that root, call `setAssetBase(url)`.

**Waiting before a capture.** Append the nodes, then `await kitReady(root)` before you capture a frame. It waits for the fonts, and for every image to load or fail.

```js
import { cardFace, packNode, roomNode, raysNode, lobbyScreen, binderScreen, summaryScreen, phoneFrame, setTilt, kitReady } from './ui/kit.js';
const card = cardFace(cards[0], { w: 420 });            // a Full Art card, 420 px wide
setTilt(card, 0.4, -0.2);                               // lean right and up, foil and glare slide
stage.append(phoneFrame(lobbyScreen({ stock: 4 }), { scale: 2.2 }));
await kitReady(stage);
```

## Builders

Every builder returns a detached element. `el.kcSize` holds its `{w, h}`.

### Cards and small parts

- **`cardFace(card, opts)`**
  - **Takes:** a `cards.json` row (`num, rarity, edition, name, group, stem, file`).
  - **Optional card fields:**
    - `src` is a photo URL that wins over `file`.
    - `debutYear`: a number sets the year, `null` hides it. The default is `GROUP_DEBUT[group]`.
    - `rate`: the Full Art odds chip. The default is `"0.3%"`.
  - **Options:**
    - `w`: width in px. The default is 287, the v7 phone card. The height is `w*85/55`.
    - `full`: `true` keeps the meta line on cards narrower than 150 px.
    - `stamp`: adds the NEW stamp.
    - `glow`: 0 to 1, the rarity halo.
    - `tilt`: `{x, y}`.
    - `look`: `'v7'` uses the v7 finish (see the gaps section).
    - `palette`: colours for the no-photo look.
  - **Photo:** a cover crop at the stem's focal point (`...-50-30` means x 50%, y 30%).
  - **Missing image:** the card gets class `nophoto` and shows the game's drawn fallback: a neutral gradient, the monogram and a silhouette. Layout does not change.
- **`setTilt(el, tx, ty, glare=1)`**: sets a lean in -1..1 with the v7 mapping. On a card it writes `--rx --ry --fx --fy --gx --gy --go`. On a pack node it calls `setTilt` on the pack.
- **`cardBack({w})`**: the back of every card (rabbit, KPOPCARDS).
- **`revealTags(card, {isNew, copies})`**: the tags under a revealed card. They read the edition, then New or `+1 copy · x2 · worth 2 shards`.
- **`hintNode(bold, rest)`**: the hint line of the opening. `HINTS` holds the v7 wording, for example `hintNode(...HINTS.next(1, 5))`.

### The v7 pack

**`packNode(opts)`**

- **Options:** `golden`, `w` (default 234; the height is `w/0.625`), `theme` (`all`, `girls`, `boys`, `solo`), `title`, `colors`, `rarity`, `floor` (`false` hides the shadow and reflection).
- **Controller methods** (on the node and on `node.kcPack`):
  - `setTilt(tx, ty, calm)`
  - `setFloat(ms)`: the idle bob and breath.
  - `setTear(p, dir)`: 16 strips peel along the perforation, and the tear front glows.
  - `setFlap(sec, dir)`: the flap's ballistic arc after the pop. It is gone by 0.75 s.
  - `setLight(v)`: the beam from the mouth.
  - `setBloom(v)`
  - `setHalo(v)`: the "Something shines" halo.
  - `setRarity(r)`: the light colour. The default is white-pink; `UR` gives warm gold and `L` gives pink. `setRarity(r, true)` uses any rarity's own colour.
  - `setEmerge(p)`: five card backs rise out of the mouth.
- **`node.parts`:** `float, obj, front, whole, body, stripsBox, strips[], tearfront, mouth, bloom, halo, emerge, shadow, refl, perf, glow`.

### Room and rays

- **`roomNode({w, h, tone, floorY, cy, motes})`**: the dark v7 room (bokeh, spotlight cone, floor line, rings).
  - Methods: `setParallax(tx, ty)`, `setTone(r)`.
- **`raysNode({kind, size})`**: god rays. `kind` is `gold`, `prism` (Full Art), `white` (the pack's light) or a rarity.
  - The node is a `size`x`size` square centred on its `left/top`.

### Phone screens

All screens are 390x844 CSS px. Scale them with `phoneFrame(..., {scale})` or `scaled(node, s)`.

**`lobbyScreen(state)`**

- **What it draws:** the top bar (rabbit, KPOPCARDS, packs pill, bell, avatar "M" for mingi), the "KpopCards / free K-pop photocard game" header, then "Your packs":
  - the golden chip
  - the real lobby pack
  - the stack of packs ("3 of 5 packs ready")
  - Open a pack and Open 5
  - three chips: the next-pack timer ring with "next pack · 12 of 40 today", the midnight refill, and "18 packs / to a sure Gold" with the pity bar
- **Below the fold:** "Choose your pack" (pack of the day first) and "Can't wait?" (ad, shards and notify tiles). After that comes the tab bar.
- **State keys and defaults:**
  - `stock 3`, `cap 5`, `shards 23`, `bell 1`, `newCards`, `claimable`
  - `nextMs 252000`, `timerUsed 12`, `timerCap 40`, `midMs`, `pityLeft 18`, `toGolden 3`, `golden`
  - `theme 'all'`, `daily {name:'TWICE'}`, `dailyUsed`, `themeCards {all:1050}`
  - `boost true`, `ads true`
  - `scroll` (px), `packTilt {x, y}`, `pressed 'open'|'open5'`
  - `safeTop 47`, `safeBottom 34`
- **Methods:** `node.update(patch)` re-renders; `node.setScroll(px)`.
- **`node.parts`:** `pack, open, open5, stack[], timer, daily, scroll, stage`.

**`binderScreen(state)`**

- **What it draws:** the Collection page: the count and bar, the tools (Binder | Grid, search, Filters, Recycle N extras), the group index chips, one binder page of 3x3 pockets, the page turner and the tab bar.
- **Pockets:**
  - Owned cards are real `cardFace` nodes, with the New chip, ×copies and the favourite star under the card.
  - Missing slots show the number, the gem, the name and the edition. They can also carry a wishlist heart.
- **`state.slots`:** up to 9 entries. Each is `{card, isNew, copies, fav}`, `{missing:{name, num, rarity}, wished}` or `null` for an empty pocket.
- **Other state keys:** `section {name}`, `sections [{name, own, total, cur}]`, `page`, `pages`, `own`, `total`, `kinds`, `extras`, `done`, `scroll`.
  - `scroll` defaults to `'page'`, which puts the page right under the top bar.
- **Methods:** `node.setProgress(own)`, `node.setScroll(px)`, `node.scrollToPage()` (measures; the node must be attached).
- **`node.parts`:** `pockets[], cards[], own, pct, bar, scroll, page`.
- **`node.pocketSize`:** 95x147.

**`summaryScreen(cards, opts)`**

- **What it draws:** the v7 end of an opening: the room, the HUD (binder, shards, sound), "N new cards for your collection", and the five cards in a fan.
  - The best card sits in the centre, lifted ×1.22 under a spotlight cone with a light pool and its glow. Gold and Full Art also get faint rays.
  - New or "x2 spare" chips sit on the cards.
  - The totals read "4 new", "1 spare, worth 2 shards" and "Best: Gold". The buttons are Open another and Binder.
- **Arguments:** `cards` is 5 entries of `{card, isNew, copies}`. Options: `{shards, title, rays, look ('v7' by default), safeTop, safeBottom}`.
- **`node.parts`:** `room, rays, cone, pool, title, tot, act, cards[{el, card, best, end:{x, y, rot, s}}], geo`.
  - Each card element already sits at its end transform. Animate from the tray or pile toward `end`.
- **Exported helpers:** `summaryOrder(cards)` and `summaryGeom(n, bestPos, vw, vh)`. They are the v7 layout maths.

**`phoneFrame(node, {dark, time, scale})`**: a minimal modern bezel with no brand.

- It draws a dynamic island, a status bar (9:41, signal, wifi, battery) in the screen's 47 px safe top, side buttons and the home bar.
- Its size is 416x870.
- `dark` (white icons) is read from the screen by default.

**Other exports:**

- `scaled(node, s)`
- `kitReady(root)`
- `setAssetBase(url)`
- Constants: `RARITY_LABEL`, `EDITION_OF`, `RARITY_COLOR`, `TONE`, `PACK_LIGHT`, `SHARDS`, `THEMES`, `GOLD_C`, `KC`, `GROUP_DEBUT`
- Helpers: `focal`, `nameSize`, `groupPalette`, `metaLine`, `fmtClock`, `fmtHours`, `pityProgress`, `gem()`, `ico()`

## CSS variables (set them per frame)

**Card (`.kc-card`):**

| Variable | Effect |
|---|---|
| `--rx`, `--ry` | Tilt (deg) |
| `--fx`, `--fy` | Holo foil offset (%) |
| `--gx`, `--gy` | Glare and gold sheen offset (%) |
| `--go` | Glare opacity |
| `--glow` | Rarity halo, 0 to 1. Colours `--gc`/`--gc2` are set by rarity. |
| `--sweep`, `--sweep-o` | The v7 light sweep: position 0 to 1 across the card, and its opacity |
| `--stamp` | NEW stamp scale. Animate the stamp's opacity directly. |
| `--rim` | Extra Full Art rim angle |
| `--nf` | Name size, set by the kit |

**Pack (`.kc-pack`):**

| Variable | Effect |
|---|---|
| `--tear` | Tear progress |
| `--light` | Light beam |
| `--bloom` | Bloom |
| `--halo` | Halo |
| `--emerge` | Card backs rising |
| `--lc` | Light colour, as `r,g,b` |
| `--perf` | Perforation opacity |
| `--packW`, `--packH` | Pack size |
| `--p1..3` | Face colours |

The foil variables (`--fx/--fy/--gx/--gy`) live on the inner `.pf` faces. Use `setTilt` for them.

**Room (`.kc-room`):** `--tone` (r,g,b), `--floorY`, `--cy`, `--tint` (Gold warmth), `--dim` (Full Art dim), `--spot`, `--px`/`--py` (parallax).

**Rays (`.kc-rays`):** `--spin` (deg), `--size`, `--rc1`. Fade the whole node with `opacity`.

**Screens (`.kc-screen`):** `--safe-top`, `--safe-bottom`, and `--scroll` on `.kc-scroll`.

**Deterministic frames.** Put class `kc-manual` on the stage or any ancestor. That stops every continuous CSS animation: the Full Art rim spin, the lobby pack float and the ray spin. Then drive `--rim`, `--spin` and `--float` (lobby pack, px) yourself. Without `kc-manual` they run on wall-clock time.

## Gaps versus the real product (on purpose or unknown)

**Visible text**

- The product uses `text-overflow: ellipsis` and `-webkit-line-clamp`. Both can draw the banned ellipsis glyph (U+2026), so every truncation here clips instead. The card name keeps at most 2 lines.
- The only special characters in the kit's text are "·" (middle dot) and "×" (copies).

**Fonts**

- These are the variable latin files from `@fontsource-variable/*` 5.x, installed with npm, because the card name needs Archivo's width axis.
- The static `@fontsource/*` packages were also installed but are not used. Their fixed weights have no width axis.

**Card finish**

- By default the card is the production CSS. That includes the `color-dodge` holo foil, whose rainbow is strong on dark photos.
- `look:'v7'` switches to the v7 prototype's card: no blend mode, a subtler film, a gold band that slides with `--fx`, and 3.4% corner radius. `summaryScreen` uses v7.
- Pick one per scene. The binder and lobby are production.

**Card meta line**

- The year comes from `GROUP_DEBUT`, which holds public group debut years. The real value is each entity's `debut_year` in the database, and it may differ for some idols.
- Pass `debutYear` to override it, or `null` to show only the group.

**Full Art rate**

- The default is "0.3%", the v7 `FULL_ODDS`. The real chip shows the catalog's computed rate.

**Standard edition**

- `cards.json` has no Standard (C) card.
- The demo shows the Standard frame on Shuhua's photo with a fake number, labelled "std (frame test)". Do not use that in the reel.

**Photos**

- None of `assets/cards/*.webp` existed while I built this, so `kit-demo.png` shows the no-photo fallback.
- I checked the photo path, the cover crop and the focal points with synthetic test images, then deleted them. Re-run `node ui/shoot.mjs` once the photos land.

**Lobby**

- Drawn signed in at phone width, as an installed app: safe areas 47/34 and no browser bars.
- The pack height is fixed at 300 px. The real one is `clamp(140px, 100svh - 420px, 340px)`; at a full 844 px screen that would be 340 and the chips would slip under the tab bar.
- Not drawn:
  - the site-switch menu (closed; its chevron is drawn)
  - the toasts
  - below "Can't wait?": Almost there, Last pull, the six colour boxes, Pull history and the footer
- The ad tile is drawn because the real lobby shows it when ads are on. Set `ads:false` to drop it.

**Binder**

- Drawn at phone width: a single page, with the index as a chip row.
- Not drawn: the Google banner under the pages, and the Filters panel (closed).
- In the demo, the missing slots (other Stray Kids members), their BV1 numbers and the index counts are illustrative. The real numbers are not in the repo.
- Section dot colours use the game's `paletteFor("group:<name>")`. The live catalog's section colours come from the server and were not verifiable here.

**Pack (v7) parts not drawn**

- Particles (canvas sparks, motes and shards), sounds, haptics and the camera shake. The animation code should add them.
- The perforation bead.
- The pointer input.
- The Full Art takeover with the typed name, the copy shatter, the hold ring and the Open 5 grid.

**Pack (v7) behaviour changes**

- `setFlap` uses fixed velocities where v7 picks random ones, so frames are reproducible.

**Rays and room**

- In v7, a dark radial over the rays hides their far end, and the 120vmax size keeps the edge off screen. Here a mask fades them instead, so a rays node of any size leaves no dark disc.
- The bokeh is sized in `cqmax` of the room where v7 used `vmax`.

**Summary**

- Drawn as v7 shows it, without the prototype-only "SAMPLE CARDS" badge and panel button.
- The shipped production summary (v6 code) differs:
  - its buttons are "Add to collection" and "Open another (N left)"
  - its chips read "+1 copy"
  - its totals read "copies, worth N shards"

**Phone bezel**

- Generic and unbranded. It is not a recreation of a real device.
