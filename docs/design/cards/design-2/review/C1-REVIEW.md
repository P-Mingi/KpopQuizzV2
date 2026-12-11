# C1 review: cards A and B, the pack and the opening

C1, art director and critic, KpopCards DESIGN-2, 10 Dec 2026. I did not make this work. Everything below comes from my own renders (Playwright, Chromium, dpr 1 and 2), not from the designers' reports.
- **Sheets:** `review/shots/`.
- **Scripts:** `review/work/` (`harness.html`, `batch.mjs`, `opening-seq.mjs`, `opening-perf.mjs`, `motion.mjs`, `sheet.py`).

## 1. Verdict

1. **Not twice yet: about 1.5x today.** Cards are close to 2x (the Holo is solved), the pack is about 1.3x, and the opening is a real event but breaks the face rule. One pass of the small fixes below gets to 2x.
2. **Ship B ("Collector Foil") plus one transplant: A's Full Art light layers inside B's Full Art.** B wins Standard to Gold on structure, face safety and Holo motion. A's is the only Full Art that clearly beats its own Gold at rest and at 95 px.
3. **The hybrid stays coherent** because both Full Arts already share one grammar:
   - no window, a floating hairline frame, a glass plate and a rainbow rim;
   - Archivo 900 condensed, with the gem bottom left.

   Only the material changes (rings visible at rest, a spotlight beam, prism leaks), and that is exactly the step B lacks.
4. **Hard-rule breaks today:**
   - D2's particles cross idols' faces at every hit from Stage to Full Art.
   - A's Era ridges and A's Holo wash sit on skin.
   - A's Full Art beam edge and dust land on the forehead and cheeks.
5. **The pack and the opening:**
   - The pack is no longer a gradient but still reads "designed on a screen": a flat UI blue, gradient text for a hero, a placeholder card outline, nothing K-pop.
   - The opening is well paced, but its hit frame is washed out by a beige full-screen flash.

## 2. Scores per edition (1 to 10)

The four criteria:
- **Beauty:** at 287 and 360 px.
- **95 px:** rarity read in the binder, blurred 2 px.
- **Motion:** an 8-step light loop on a live 287 px card.
- **Face:** skin crops at dpr 2, at rest and under four lights, plus a heatmap of what the light changes.

| Edition | A beauty | A 95 px | A motion | A face | B beauty | B 95 px | B motion | B face |
|---|---|---|---|---|---|---|---|---|
| Standard | 7 | 8 | 4 | 10 | 7 | 8 | 4 | 10 |
| Stage | 5 | 6 | 4 | 9 | 7 | 8 | 6 | 10 |
| Holo | 6 | 8 | 8 | **4** | 8 | 9 | 9 | 7 |
| Era | 7 | 9 | 7 | **3** | 8 | 7 | 6 | 8 |
| Gold | 7 | 9 | 5 | 10 | 7 | 8 | 5 | 10 |
| Full Art | 7 | 9 | 8 | **5** | 6 | 6 | 7 | 7 |
| Back | 7 | 7 (tells) | 5 | n/a | 6 | 7 (tells) | 5 | n/a |

**Standard.**
- Nearly identical in A and B: ivory art paper, a printed strip, no foil.
- That is right for a 60 % card, and the strip settles the light Winter photo for good.

**Stage.**
- **A:** today's card again (a full-bleed photo over a black band). Its spot UV beams are invisible at rest.
- **B:** a spun-steel frame, an octagon window and rays that turn with the light. This is the first real ladder step.

**Holo.** Both now show.
- **A:** the rainbow film lies on the photo and blooms hard under the live dodge layer. But its pink wash and dots sit on Felix's cheek, jaw and chin at rest and at 4 of 8 light positions (`05-face-check-crops.png`, `06-motion-Holo...png`). At 95 px his face looks pink.
- **B:** a navy reverse holo round an arch window. A rainbow wave crosses about 70 % of the card in motion, and the photo stays clean at rest. This is the best card in either direction.
- **B's leak:** its lit dots touch the hairline and the left cheek edge.

**Era.**
- **A:** a lenticular violet poster that flips to colour with the tilt. It is the boldest idea here. But its ridges and light column cross the whole face, and the face is violet at rest.
- **A's year:** the big year reads `photo_year`, which the product card lacks, so production would print the debut year 37cqi tall.
- **B:** selective colour (a natural face, violet hair and clothes) with etched glints. It is fan-safe, but at 95 px it reads as "a purple photo".

**Gold.**
- **A:** a heavy engraved board. It is more "gold object" at 95 px.
- **B:** a finer braided frame. It is classier but lighter.
- **Both in motion:** only a frame sweep, so the Holo moves far more than the Gold. That breaks "weight rises with each edition".

**Full Art.**
- **A:** visible rings, a beam, prism leaks and a floating frame with crop marks. It is clearly the top card, if busy (the rings make a target on the chest). Its beam edge runs down to the eyebrow, and dust specks land on the cheeks.
- **B:** at rest it is a darkened photo with a rainbow rim. It is the dullest rare card blurred at 95 px, and it loses to its own Gold.

**Backs.**
- **A:** the embossed dots and the ivory seal read as a printed photocard back.
- **B:** the ring text and pink corners read as a game UI.
- **Tells:** truthful in both.

**Sorting, legibility, rules.**
- **Same photo at 95 px, blurred 2 px:** both directions sort at a glance, in order and shuffled (`03-*.png`). B's Standard and Stage are the closest pair.
- **Legibility on Winter at 62, 95, 150, 287 and 360 px:** both pass (`04-*.png`). A's Era year is clipped at 62 px. B's gem chips at 62 px are the better small-size solution.
- **Exclusive colours:** gold metal appears only on Gold in both. B's Holo rainbow runs along the outer edge at two corners, which reads as a partial rainbow rim at 95 px.
- **Pokemon words and logos:** none, in any `.js`, `.css` or `.html` file.
- **Forbidden characters:** no em dash, en dash, ellipsis or emoji in any player text.
- **GPL code:** no sign of poke-holo code (no `--pointer-*` or `card__shine` names; the technique is written differently).
- **One shared risk:** diamond, star, then a crown for the second-highest tier, bottom left, echoes TCG Pocket's rarity marks, and the pack now prints it as a row (section 5).

## 3. The pack and the opening

Score: **pack 6/10** (today 2), **opening 7/10**, **together 6.5/10**.

### The pack

What works:
- Flat ink in place of the gradient, real crimps, notches and a ragged tear, and a small sticker instead of a giant mascot.
- The **Golden pack**, champagne pearl with a black obi, is D2's best object: a real product that no longer borrows the Gold card's metal.

Why the regular pack still smells generated (`11-pack-closeup-in-opening.png`, `design/pack/shots/pack-regular-tilt-a.png`):
1. **The body is a screen colour.** `#2A45D8` flat plus uniform noise has no ink density, no film sheen and no pillow. At rest it is a straight rectangle: a blue card, not a sealed bag.
2. **"BV1" is pastel gradient text.** Real foil is mostly neutral silver, with colour only near the hot highlight. Here every letter is evenly pink, mint and blue.
3. **The "hand of five cards" is a thin outline with crop marks.** It reads as an empty image placeholder icon.
4. **The gem monogram shows at rest.** It is icon confetti.
5. **Seven tracked-caps micro-labels of equal weight** (`BV1 · SERIES 1`, `LOT 2612 · A`, `1 OF 6 EDITIONS` and more) make the "spec-sheet streetwear" template.
6. **Nothing says K-pop or what is inside.** A set code means nothing to a fan; a chase card or a concept does.
7. **In the lobby hand, the Golden pack is mostly hidden** in the fan.

### The opening

My captures: Gold and Full Art, autoplay, `?cards=A` and `?cards=B`, one frame every 150 ms of the opening's clock, 390 x 844 at dpr 2, 100 to 116 frames each (`07-*` to `09-*`).

**Works:**
- **Ascending order.**
- **Truthful tells:** the warm leak at the notches, the prism turn for a Full Art, the stack edges, the back glowing in the edition colour.
- **Escalation:** each step's "shown at" time is clearly longer.
- **Gold:** the slow turn through the edge with a light slit is a real event.
- **Full Art:** the typed name, "6 of 6 · 1 in 333 cards" and "Your first Full Art" feel earned.
- **The summary fan:** good.

**Timing:**
- **Everyday pack** (clip): the summary at 8.5 s and the buttons at 9 s, inside U1's 10 s.
- **Gold:** 12.3 s from the tear to the buttons. **Full Art:** 14.6 s. Both are fine for 1 pack in 14.

**Does not work:**
1. **Particles on faces (hard rule).** Hit bursts start at the card centre, which is the face.
   - **Stage:** a dust triangle between Miyeon's brows.
   - **Holo:** glints on Hyunjin's cheek.
   - **Gold:** 60 sparks over Yeji's eyes and mouth for about 300 ms.
   - **Full Art:** 56 sparks over Bang Chan's eyes and mouth for about 1 s (`10-*.png`).
2. **The hit flash** (`#FFF8EE` at .45 or .6, z-index 15) sits above the card. The frame where the rare face appears is a beige-grey fog with a pale card.
3. **The Spotlight world reads as pink haze.** When the Full Art is flung, a screen-sized blurred face fills the view for about 300 ms (`09d`, 14.7 to 14.9 s).
4. **The copy shatter cracks across the idol's face** (Felix, 4.8 s).
5. **Gold and Full Art summaries end on "Gold guarantee reset: a Gold within 30 packs"**, a deflating line at the peak.
6. **D2's clips use the kit cards, not A or B.** In `everyday.mp4`, Yeji's Stage card looks like a Gold.

### Performance

Measured with `--cpu 4 --fps 3000` at 390 x 844, dpr 2, with a box load of 1.1 to 1.9.

| Case | A | B |
|---|---|---|
| Live Holo (own loop / my shared loop) | 60.2 / 60.2, 59.3 | 60.0 / 59.4, 60.1 |
| Live Full Art (own / shared) | 60.5 / 59.6, 59.0 | 60.2 / 60.2, 60.3 |
| Binder (own / shared) | 60.6 / 60.1, 59.9 | 60.1 / 60.1, 60.1 |
| Opening, Gold pack, cards phase (kit: 52.1 fps, worst 83 ms) | 46.2 and 42.9 fps, worst **267 ms** | 46.7 and 50.4 fps, worst 100 to 150 ms |
| Opening, Full Art moment | 46.1 fps, 43 frames over 20 ms | 52.5 fps, 38 frames over 20 ms |

- **Single cards and the binder** are at 60 in both directions. Headless rAF saturates there, so this only proves there is no per-frame main-thread work.
- **In the opening, A hitches 183 to 267 ms** when a face mounts (the pile, card 3, the Holo, the summary). These are its canvas textures drawn on first use.

## 4. Fix lists (ranked, each under 30 minutes)

### Fixes for A

Items 1 and 2 travel with the Full Art transplant. The rest apply only if the owner picks A.

1. **(Hard rule) Full Art beam on the forehead (`.pa-beam`).**
   - Cut the beam mask at the top of the hair (focal y minus 22 % of the height, about 8 % from the top) in place of 27 %.
   - Add the face ellipse to the beam's mask.
2. **(Hard rule) Full Art dust (`.pa-motes`).** Bake the 46-speck dust canvas with the face ellipse (x 1.25) cleared.
3. **(Hard rule) Holo wash and film on skin.**
   - Grow the R face ellipse from `29k% x 26.5k%` to `36k% x 34k%`, lower it 4 % to cover the chin, and raise the clear core from 72 to 85 %.
   - Apply it to `.pa-wash` and to the dodge `.pa-film`.
   - Target: no orange on skin in heatmap `05b`, except the glare.
4. **(Hard rule) Era ridges and light column on the face (`.pa-ridge`, `.pa-lcol`).**
   - Mask both with the face ellipse, feathered over 10 %.
   - Optional: show the face area of image B at .35 at rest.
5. **Gold in motion.**
   - Add a glitter tile on the board (two counter-moving copies, opacity `lo x .8`).
   - Make the sweep core 1.0 and 30 % wider.
   - Add a second sweep on the plaque bevel.
   - Target: Gold's lit change at least equal to Holo's.
6. **Mount hitches.**
   - Export `warm(sizes)`: it draws the ocean film, guilloche, gold mask, dust and duotone for 287, 137 and 104 px.
   - D2 calls it at `tear:start`.
   - Target: no frame over 100 ms at 4x.
7. **Stage.** Add a 3cqi mint-silver rule round the photo, with the spot UV beams at .15 at rest.
8. **Era year.** Mark `photo_year` as a proposal for the port, or set the fallback at 18cqi with the word "Debut", so it never reads "Era 2018".
9. **Hide the Era year below 95 px.**
10. **Missing tag.** Move it from the dashed box on the photo into the plate, as a pill above the name, as U1 asked.

### Fixes for B (the shipping direction)

1. **(Hard rule) Holo dots on the hairline and cheek edge.**
   - In the baked R masks (`maskVars`), grow the face and neck ellipses by 12 % in width and 8 % upward.
   - Target: no lit dot within 4 % of the card width of skin, at any of 8 light positions.
2. **(Hard rule) Full Art lit rings on the cheek edge and forehead.** The same growth on the L ring mask.
3. **Full Art transplant (the hybrid).**
   - Port A's `aura` rings, visible at rest at .35 to .45 outside the face.
   - Port A's `.pa-beam` (with A fix 1) and its three prism leaks (`.pa-flares`) into `ed-full`.
   - Lighten the falloff from `rgba(10,6,22,.78)` to `.55`.
   - Target: blurred at 95 px, Full Art reads richer than both Holo and Gold (last row of `03-same-photo-95-blur-AB.png`).
4. **Gold.**
   - Make the light guilloche copy swap visibly (opacity `.1 + .9 x |lx|`).
   - Add a glitter tile moving against the sweep, and a name glint like A's.
   - Thicken the frame from 6.6 to 8.5cqi, so Gold outweighs Holo's 7cqi body.
5. **Holo outer edge.** Keep a 1.2cqi plain navy margin, so the rest wave never forms a partial rainbow rim (that rim belongs to Full Art).
6. **Era halo.** Halve the colour ellipse feather and extend it 10 % down to the neck. Today the collar is half violet and the face looks like an oval cut-out.
7. **Era at 95 px.**
   - Raise the rest glow from .2 to .35 at binder size.
   - Deepen the shadows from `#0D051A` to `#08030F`.
   - Target: it reads rarer than Holo when blurred.
8. **Stage against Standard.** Lower the steel ramp's lightest stop from `#D9DFE2` to `#C3CBD0`, so the light-framed pair sorts faster.
9. **Back.** Tone the pink corners to `rgba(255,92,152,.5)` and lighten the ring text toward A's printed-photocard calm.
10. **Gold gem.** With the owner's yes (section 5), draw an original Gold gem in place of the crown, here and in `gems.js`.

### Fixes for D2 (pack and opening)

1. **(Hard rule) Particles off faces.**
   - Emit hit bursts from the card perimeter outward.
   - Draw glints only in the frame band and the plate.
   - Calls: `opening.js` 529, 534, 540, 548, 554, 555, 757, 877 and 982.
   - Target: zero particles inside the photo during a hit, and confetti below the card's bottom edge.
2. **(Hard rule) Shatter cracks.** Start them at the corners and stop them at the face ellipse, or dim the photo to 40 % for 90 ms first.
3. **The flash.**
   - Move `.flash` under the card layer.
   - Make it a radial bloom: clear at the centre, warm .6 at the card edge, 0 at 70vmax.
   - Target: the card is the sharpest and brightest thing on the hit frame.
4. **The Spotlight world.**
   - Fade it out at `fling` start (200 ms).
   - Raise `w-shade` to .6.
   - Blur from the photo's top 35 % (backdrop, not skin) at scale 1.6, saturation .7.
   - Target: a dark stage with coloured beams.
5. **"BV1" foil.**
   - A neutral silver base (`#8E96A3` to `#E9EDF2`).
   - Diffraction only within ±20 % of the specular band, which gets a white core.
   - At rest about 80 % of the letters read silver.
6. **The outline card hand.** Replace it with the Lightstick Sea dots (both card directions' Holo crowd) as tone-on-tone ink rising from the BV1 line, with spot foil on the near rows under one beam. It ties the pack to the chase card and to K-pop.
7. **The body as metallised film.**
   - Grade the ink from `#2338C4` at the centre to `#0F1C70` at the crimps.
   - Add one broad sheen always present (white .07).
   - Pinch the silhouette 3 % toward the crimps.
   - Hide the monogram at rest.
8. **Labels.** Keep three on the front: the wordmark, "Series 1 · All idols" and "5 photocards". Move the lot code and "1 of 6 editions" to the back seam.
9. **Remove "Gold guarantee reset"** from the summary. Keep it on the odds page and the lobby chip.
10. **Pre-build and re-record.**
    - Pre-build the five faces hidden at `tear:start` (`live:false`, then `await M.ready()`).
    - Re-record both clips with `?cards=B`.
    - Target: no mount frame over 100 ms at 4x.

## 5. What none of them did that would add the most "I want to collect these"

1. **The bias rainbow.** The strongest loop in sports cards is the "rainbow": every parallel of one player. We already have six editions per idol.
   - **Show that idol's six-edition ladder everywhere a card appears:**
     - in the opening's line, "Felix · 3 of 6 editions";
     - as a six-gem strip on the card page;
     - as a tiny gem row in the binder foot.
   - **Each pull then counts:** a Standard becomes progress on a personal chase, and a missing Gold becomes a named target.
   - **Data:** no new data.
2. **Provenance on the back.** Print "Pulled 10 Dec 2026 · Pack 41" in the back's mono line at the moment of the pull, visible when the card page flips the card. It makes each copy "mine", like a dated ticket.
   - **Data:** the acquisition date exists. A pack counter is a small, marked proposal.
3. **The chase on the wrapper.** Real boosters sell their chase card. Print a foil silhouette of the series' Full Art on the pack, and change it each series. The wanting starts before the tear, and wrappers become collectible too.
4. **An owner decision on the gems.** Diamond, star and crown, bottom left, are the marks R2 lists as Pocket trade dress. Replace at least the crown now, while it is cheap. Our own Gold gem would also make the ladder feel like ours.
