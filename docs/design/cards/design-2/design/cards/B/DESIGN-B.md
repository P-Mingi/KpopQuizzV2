# Direction B: Collector Foil

D1-B, KpopCards DESIGN-2, 10 Dec 2026. Module: `B/cards.js`. Gallery: `B/index.html`. Shots: `B/shots/`.

## Concept in 5 lines

1. Each edition is a print material, and each step up the ladder adds a material that catches light in a new way: paper, spun steel, lightstick foil, etched ink, engraved gold, and a prism stage.
2. The layout changes with the material: the window shape, the frame width, the crop and the plate all change, so the six editions read apart at 95 px even when blurred.
3. Light never touches skin. A face-safe mask is computed for every card from the focal point in the file name, through that edition's own window and crop.
4. Rainbow appears in only two places. The Holo carries it inside a moving wave of lightstick dots. The Full Art carries it on its rim and in ripple rings that only the light reveals.
5. Every effect is a transform or an opacity on layers painted once. A binder page costs nothing per frame. The only blend layer is on the live Holo.

## Round 2 (C1 review, 10 Dec): every change

C1 chose Collector Foil to ship, with A's Full Art light layers transplanted into B's Full Art. I applied the ten "Fixes for B" in C1's order, plus the integrator's three decisions. Round-1 shots are kept in `shots/round1/`.

### The ten fixes

1. **(Hard rule) Holo dots off the hairline and cheek edge.** The face-safe masks grew several times, and the last steps were driven by an automated 8-light check (see Verification below).
   - **Face zone** (photo %, around the file-name focal point): from `30 x 24` (clear core 80 %) to `54 x 34`, centred 1 % higher, clear core 90 %. The edge is sharper and much wider.
   - **New jaw band:** `44 x 18` at +20 %.
   - **Neck column:** from `15 x 13` at +31 % to `29 x 23` at +33 %, clear core 85 %.
   - **Why so wide:** the focal points in the file names are not exact. Felix's face sits about 8 % left of his `50-30`, so a symmetric zone has to clear the full width at face height. Foil now lives above the head, in the corners, on the shoulders and on the clothes, never beside a cheek.
   - **Holo crop** eased from x1.27 to x1.18, so a tight face no longer touches the arch.
2. **(Hard rule) Full Art rings off the cheek and forehead.** The same face, jaw and neck zones are baked into every Full Art mask: the aura, the beam, the flares and the floating frame's head mask.
3. **Full Art transplant (the hybrid).** Written as our own code inside `ed-full`. B's layout, type, gem position, rim, glass plate and floating frame are kept.
   - **Aura rings, visible at rest:**
     - concentric rings around the focal point;
     - a mask = rings, A's aura band (clear core 40 %, peak at 66 %), and the face, jaw and neck zones;
     - over a 244 cqi conic spectrum that turns with the light (`rotate(lx x 70deg + ly x 30deg)`);
     - opacity .62 at rest, rising to 1.0 with the light (.85 at binder size);
     - the sliding light band lives in the same masked group;
     - line widths floored at 0.6 / 1.2 / 2.4 px against moiré.
   - **Spotlight beam:** A's conic cone with spectral edges, from a lamp 40 % above the card, turning -9 deg x lx. It applies A's fix 1: its mask fades out at the focal y + 4 % and carries the face, jaw and neck zones, so the edges never reach the eyebrows.
   - **Three prism flares** at the card's edges, the front plane (x 4, y 3 cqi with the light), masked by the face zones. A check without the mask showed flare 2 reaching an off-centre jaw, so the mask stays.
   - **Falloff lightened** from `rgba(10,6,22,.78)` to `.55`. Round 1's fixed-colour ring layer was removed.
   - **At binder size:** rim width max(2.5 px, 2.5 cqi), a stronger edge glow, aura .85, beam and flares at full strength.
   - **Not ported:** A's dust specks (C1 found them on cheeks) and A's crop marks. B's floating hairline frame already plays that role.
4. **Gold.**
   - **Frame:** 8.5 cqi on the sides and top (6.6 at the bottom, where the plate sits), so Gold outweighs Holo's 7 cqi body. The guilloche braid was regenerated for the wider band (amplitude 2.0) and the bevel moved to 7.6 cqi.
   - **Emboss swap:** the light guilloche copy now swaps visibly, opacity `.1 + .9 x |lx|` (written as `max(lx, -lx)`).
   - **Glitter:** a tile that moves against the sweep (-14, -8 cqi; opacity .18 + .62 x on).
   - **Name glint:** a 22 cqi window slides along the name with the light, and a bright copy inside it counter-slides so it stays on the letters. It shows on live and lit cards only.
   - **Crop:** x1.12 (it was x1.20), so the face clears the thicker frame.
   - **Plate:** the inner hairline is now a single top rule.
5. **Holo outer edge.** A plain navy margin of 1.2 cqi: the frame-ring mask starts 1.2 cqi in, and the dim dots stop there too. The rest wave can no longer form a partial rainbow rim.
6. **Era halo.** The colour subject's feather is halved (clear core 75 %, it was 50 %) and the zone extended 10 % down to the neck (`34 x 35` at +12 %). The collar is now in colour and the face no longer reads as an oval cut-out. The Era glow band also ends at mid-card, so it never reaches the jaw.
7. **Era at 95 px.** The rest glow rises from about .2 to .35 / .4 / .35 at binder size. The duotone shadows deepen from `#0D051A` to `#08030F`.
8. **Stage against Standard.** The steel ramp's lightest stop goes from `#D9DFE2` to `#C3CBD0`.
9. **The back.**
   - The pink corners are toned to `rgba(255,92,152,.5)` at 0.4 cqi.
   - The ring text moves to weight 400 at `rgba(232,224,255,.5)`.
   - The ring rules move to .22 alpha.
   - It now reads calmer, closer to a printed photocard back.
10. **Gold gem: an option only (the owner's decision is pending).**
    - **The new mark:** an original faceted ingot (a top face over a front face), exported as `GEM_NEW`.
    - **How to use it:** `cardEl(card, { gemSet: 'new' })` and `ladderEl(owned, { gemSet: 'new' })`, and `?gem=new` in the gallery switches every card, the legend and the ladders.
    - **The default stays the crown.**
    - **Comparison sheet:** `shots/gold-gem-crown-vs-ingot.png` (200, 105 and 62 px, plus the ladder).

### New: the ladder strip (the "bias rainbow")

- **Signature:** `ladderEl(owned, opts)` is exported from `cards.js`. `owned` takes edition codes (`'C'` to `'L'`) or edition names (`'std'` to `'full'`).
- **What it draws:** six gems in a pill, owned lit in their edition material (steel, gold and prism gradients included) and missing hollow (a 1.6-unit outline), then the text "3 of 6 editions".
- **Options:**
  - `name`: prints "Felix · 3 of 6 editions";
  - `label`: replaces the count text;
  - `size`: gem px, 14 minimum, default 18;
  - `theme: 'light'`: product gem colours on the light sheet, for the binder foot and the odds page;
  - `compact`: gems only;
  - `gemSet`: the new Gold gem.
- **Accessibility:** `role="img"`, with an `aria-label` that lists owned and missing editions by name.
- **In the gallery:** shown under the 360 px row (Felix 3 of 6, Yeji 5 of 6, Bang Chan 6 of 6, the light 14 px version and the compact version).

### Verification (round 2)

**Same photo at 95 px, blurred 2 px** (`shots/same-photo-95-blur-winter-felix.png`):
- Winter (the lightest photo) and Felix, in the four same-photo editions in order and shuffled, plus the full ladder sharp and blurred.
- The four sort at a glance: an ivory strip, a steel frame with a mint plate edge, a navy arch, a heavy gold frame with a black plate.
- In the blurred full ladder, the Full Art is the only rainbow-bordered card. Its glow, rim and shoulder arcs make it the most colourful card, next to the heaviest metal card, Gold.

**8-light face check** (`work_b/facecheck.mjs` and `facecheck.py`, outside this folder; sheet `shots/face-check-8-lights.png`):
- **Cases:** six editions x their own photo + Winter + Felix (16 cards), 8 light positions, 287 px at dpr 2.
- **Method:**
  - render the card lit (A), then with the photo-plane foil hidden (B), then with the frame foil hidden (D);
  - skin = an oval fitted to a face detector's box (scikit-image's LBP frontal-face cascade), forehead to chin, plus the neck;
  - colour alone could not tell pale skin from blond hair;
  - grow the skin by 4 % of the card width (11.5 css px), then count pixels that change by more than 24 levels inside that zone.
- **Result:**
  - photo-plane foil: 0 px on every card and every light;
  - frame foil: 0 px everywhere;
  - 2 px on one light of Bang Chan's Full Art, a speck exactly at the 4 % boundary;
  - 46 and 53 px on the Holo under the plus-lighter blend.
- **The Holo specks are not foil.** They are single-pixel compositing differences on hard photo edges (eye corners, earring, the arch's bevel line), identical under all 8 lights, caused by the blend's render path. With `blend:false` the same check gives 0 px.
- **Hyunjin (profile) is not found by the detector.** His case uses the colour-only skin mask (dark hair, so it is reliable there) and scores 0.

**Legibility, Winter and Felix** (same method as round 1):
- Every text item is still at least 4.5:1 and every gem at least 3:1. The minimums are unchanged: name 12.2 px at 105, edition word 10.5 px, gem 14 to 15.4 px, meta 9.5 px at 150.
- One regression found and fixed: at 62 px the Gold name started on the new 8.5 cqi frame (1.4:1). The 62 px text column moved to 10 cqi, back to 7.4:1.
- The Full Art edition word is 9.5 to 9.7:1, the Gold name 7.5 to 7.6:1.

**Performance**, `--cpu 4 --fps 3000`, 390 x 844, medians of 5 runs, box load 0.5 to 1.8:

| Case | dpr 1 | dpr 2 |
|---|---|---|
| Live Full Art (`?solo=L&auto=1`), with aura, beam, flares, rim | 59.1 (57.4 to 59.9) at load 0.5; 56.2 (50.8 to 58.3) and 53.8 (52.9 to 59.8) at load 1.1 to 1.7 | 58.1 (55.3 to 60.2); 55.8 (53.9 to 59.5) |
| Live Holo (`?solo=R&auto=1`) | 60.1 (58.9 to 60.4); 59.8; 57.7 | 59.0 (57.4 to 60.3); 58.9 |
| Binder (`?view=binder&auto=1`) | 60.3 (60.1 to 60.4), worst frame 16.8 ms | |
| Live Gold / live Era | 60.3 / 60.2 | |

- **Full Art trace:** no rasterization in any frame. Style costs about 2.3 ms per frame (under the 4x throttle), and the rest is the software compositor drawing 9 render passes, about 16 ms per frame.
- **Why:** the Full Art is the heaviest card because it carries three masked light groups (aura, beam, flares), the masked frame and the spinning rim. On a phone GPU these passes cost little.
- **Measured and rejected:** removing the flare mask saved about 4 fps but let a flare reach Felix's jaw, so it stays.

### What round 2 cost, honestly

- **Less photo foil beside the cheeks.** The face zone is wide because the focal points are approximate. The Holo's photo dots and the Full Art's rings now live above the head, in the corners and on the shoulders.
  - The frame-plane foil (Holo body, Stage steel, Gold metal) is untouched.
  - With a face box per photo (proposal 1 below), the zones could shrink back to the real face and the aura would wrap the hair again.
- **Full Art at rest is richer than round 1, not dramatically so at 287 and 360 px.** The aura shows on the shoulders and in the corners, and the beam's spectral edges and the flares at the edges. At 95 px it is the most colourful card on the page. In motion (`shots/motion-L.png`) it is clearly the top card.

## The module (CONTRACT.md)

- **Exports:** `DIRECTION = { id: 'B', name: 'Collector Foil' }`, `setAssetBase`, `cardEl`, `cardBackEl`, `setLight`, `attachTilt` and `ready`, exactly as the contract specifies. Round 2 adds `ladderEl` and `GEM_NEW`.
- **Optional extras:** `opts.blend` (live Holo only; `false` gives the alpha fallback) and `opts.gemSet` (`'new'`: the ingot Gold gem).
- **Size:** the element is exactly `w` x `round(w / 0.6472)` px. It is a container (`container-type: inline-size`), and everything inside it is in `cqi`, with `max(Npx, Xcqi)` floors where U1 sets minimums.
- **Size bands:**
  - 287 px and up: the full layout.
  - 150 to 286 px: the number shortens to 4 digits (and hides at 150 to 200 px). The plates grow to hold the pixel floors.
  - Below 150 px: the binder layout, with the name and the gem plus edition word only, and no meta line.
  - 80 px and below: name and gem only.
  - 50 px and below: gem only.
- **The light model:** `setLight(el, x, y, on)` writes three numbers (`--lx`, `--ly`, `--lo`) on the card's moving layers only, plus the lean on the tilt node.
  - The three numbers are registered with `@property` and `inherits: false`, so no static element restyles.
  - Every moving layer reads them only inside `transform` or `opacity`.
  - No image value (gradient or mask) depends on a variable. Focal-dependent masks and gradients are baked inline when the card is built, because a `var()` inside an image re-substitutes and repaints every frame (measured: 25 to 40 ms per frame before the fix).
- **`attachTilt`:** pointer input (mouse, pen, or a pressed finger) and `deviceorientation`, smoothed by a soft spring (k 0.16). It zeroes on the first gyro reading and clamps to plus or minus 22 degrees. On iOS it asks for permission on the first press. It is a no-op under reduced motion (`html.rm` or `prefers-reduced-motion`).
- **Integration note for D2:** build the focused reveal card with `live: true`, which gives the `will-change` hints, the Holo blend and the Full Art rim spin. To drive the light by script, set `el.dataset.auto = '1'` (pointer and gyro then step aside) and call `setLight`. `setLight` also works on a grid card for a still shot.
- **Textures are generated at load, with no image downloads:**
  - paper grain (canvas noise, 128 px tile);
  - gold glitter (canvas, 96 px tile);
  - the lightstick dots (canvas bitmap, 600 x 927, two dot sizes);
  - the guilloche braid (SVG: 6 sine strands following the frame band, plus a light copy offset 0.18 units for the emboss);
  - the frame-ring masks (SVG, even-odd paths);
  - the back lattice (SVG tile).
- **Gems:** the product's own gem shapes (circle, diamond, 4-point star, 5-point star, crown, double sparkle) are kept as the scan device. They now have materials (gradients) and a dark chip below 80 px.

## The editions

The shared type block sits in one place on all six editions: the name, then the gem and edition word right under it, then the meta line. The text column starts at 11 cqi from the left (10.5 cqi in the binder layout since round 2, to clear the 8.5 cqi Gold frame). The edition line sits at `bottom: 14cqi` from 287 px up, at `calc(8.6cqi + 12px)` from 150 to 286 px, and at `6.5cqi` in the binder. That is why gems line up across a binder row.

Cost key:
- **static:** painted once into the card's layer.
- **moving:** its own composited layer, transform or opacity only, on live cards only.
- **masked group:** a static mask over moving children, which costs one render pass per frame on a live card.
- **blend:** a mix-blend layer.

Cards built without `live` have no `will-change`, no animation and no blend.

### Standard (C, 60%): matte art paper

The card is ivory uncoated stock, with the photo printed in a window and the name in ink on a paper strip. There is no foil. The only light is a satin sheen.

| Layer | What and how | Light and tilt | Cost |
|---|---|---|---|
| Paper | Radial ivory ramp `#F4EFE6` to `#EAE3D5` to `#DED5C4`, plus canvas fibre grain (64 px tile) | none | static |
| Print shadow | A 3.5% top shadow on the strip | none | static |
| Window | Inset 4.6 cqi, radius 1.2 cqi, ink keyline `rgba(30,24,36,.55)` plus a white 0.9 cqi halo; crop x1.00 | none | static |
| Sheen | A white band at 20% alpha, 104 degrees | x 42 cqi; opacity .25 + .75 x on | moving |
| Glare | A soft white radial (max .22) | x 34, y 52 cqi | moving |

- **Colours:** name `#1B1722`, edition word `#403A4C`, gem `#666D7E` (3.7:1 on ivory), meta `#5A5466`.
- **The strip:** 35 cqi tall at 287 px and up, 42 cqi at 150 to 286 px, 38 cqi in the binder, 44 cqi at 62 px. It holds 4.5:1 type whatever the photo, which settles the light Winter photo for good.

### Stage (U, 24%): spun steel and stage-light rays

The frame is radially brushed steel whose brushing points at a lamp above the card. Stage lights hit the side rails as bright rays that turn with the light. The photo is untouched.

| Layer | What and how | Light and tilt | Cost |
|---|---|---|---|
| Steel | Cylinder ramp `#6F797F` / `#BCC5CA` / `#7E888E` / `#D9DFE2` / `#87919A` / `#C7CFD3` / `#6C767C` under a repeating conic (0.28 degree steps) brushing from (50%, -38%) | none | static |
| Mint rim | A chamfered octagon 0.65 cqi outside the window, `#C8FFE9` to `#4BE3A3` to `#1C9C6B` | none | static |
| Window | Inset 5.5 cqi, an octagon with 7 cqi top and 4 cqi bottom chamfers (clip-path, painted once); crop x1.13 | none | static |
| Plate | Smoked glass `rgba(9,16,15,.80)` to `.96`, skewed 4.2 degrees, with a 0.6 cqi mint top edge and a mint glow | none | static |
| Rays | 6 narrow conic rays (white .7 to .95 and mint `#C8FFE8`) from the lamp point, aimed at the side rails | rotate -13 deg x lx; opacity .7 + .3 x on | moving, in a masked group (frame ring) |
| Streak | A specular band, 0.95 core | x 50 cqi; opacity on x .95 | moving, same group |
| Glare | max .30 | as above | moving |

Colours: name white, edition and gem `#4BE3A3` (gem gradient `#B8FFE2` to `#1E9E6C`), meta `#B9C6C9`.

### Holo (R, 10%): "Lightstick Sea" reverse holo

The card body is a night-blue foil printed with rows of lightstick dots arranged in arcs around a stage below the card, like a stadium crowd seen from the stage. A colour wave runs through the crowd: at rest it sits in two corners; when tilted it sweeps across the body and over the photo's hair, clothes and background. The face is never touched. The photo window is an arch (a stadium tunnel), which no other edition uses.

| Layer | What and how | Light and tilt | Cost |
|---|---|---|---|
| Base | Radial `#2A5699` / `#163066` / `#0C1A3D` / `#08112A` (a glow from the stage below) | none | static |
| Dim dots | Canvas bitmap of about 4,000 dots, 0.62 cqi, `#BFD7FF` at .36 | none | static |
| Bevel | A bright arch edge `#F2F8FF` / `#8EB4E6` / `#6A90C8` | none | static |
| Window | Arch (radii 43 x 30 cqi at the top, 3 cqi at the bottom), inset 7 cqi; crop x1.18 (x1.27 in round 1) | none | static |
| Photo dots | The same dots at .24 on the photo, with the face-safe mask (face, jaw and neck zones mapped through the arch window and the crop; see Round 2) | none | static |
| Scrim | Bottom gradient to `rgba(4,8,24,.96)` | none | static |
| Wash | Rainbow band at about .42 (`#FF4D86` `#FFC440` `#63F59A` `#3FC8FF` `#9660FF`) | x 62, y 70 cqi from a rest offset of (-6, -4) | moving, in a masked group (frame ring) |
| Lit dots | Bigger dots (1.12 cqi, the static mask) over a sliding spectral band | the band slides x 62, y 70 cqi; the dots stay put and light up where it passes | moving, nested mask (1 more pass) |
| Flash | A white specular line through the middle of the band | as the band | moving |
| Sheen | Pale blue diagonal | -30 cqi x light | moving |
| Photo foil | Big lit dots on the photo: mask = face-safe ellipses, the dots bitmap, the arch, and a fade above the text zone | band as above; opacity .35 + .6 x on | masked group, plus **plus-lighter** on the live card (the one blend layer; alpha fallback) |
| Glare | max .55 | | moving |

- **Colours:** name white, edition and gem `#8FD0FF`, meta `#C5D6F0`.
- **Why it now shows:**
  - The foil covers about 70% of the card, against 0% before, and none of it is on skin.
  - The colour is carried by high-frequency dots (which read as material), never by a wash on the face (which reads as a stain).
  - The dark base makes the lit dots pop.
  - See `shots/motion-R.png` (8 frames of the light loop) and `shots/lights-R.png`.

### Era (SR, 4.5%): frameless etched ink, with its own typography

The first frameless card. The face stays in natural colour. Everything around it (hair, clothes, background) is printed as a violet ink duotone, engraved with diagonal hairlines that glint iridescent (lilac, white, cyan, pink) as the light passes. The type switches to Archivo Expanded.

| Layer | What and how | Light and tilt | Cost |
|---|---|---|---|
| Colour photo | Full bleed; crop x1.00 | none | static |
| Duotone photo | The same photo through an SVG filter: luminance mapped to a table, shadows `#0D051A`, mids `#54218C`, highlights `#CCA3FA`; masked by a soft subject ellipse so the face stays in colour | none | static (filter painted once) |
| Etch | Hairlines at -58 degrees, `rgba(236,224,255,.24)`, period max(1.7px, 0.76cqi); face-safe | none | static |
| Iridescent glow | A soft band `rgba(200,160,255,.2)` / `rgba(140,230,255,.24)` / `rgba(255,170,225,.2)` | x 62, y 70 cqi | moving, in a masked group (face-safe, kept out of the text zone) |
| Lit lines | The same hairlines as a mask over a sliding band `#E9DAFF` / `#FFFFFF` / `#8FE6FF` / `#FFB6E4` / `#C9A8FF` | the band slides; the lines light up line by line | nested mask |
| Plate | Violet ink gradient to `rgba(14,5,28,.97)` | none | static |
| Edge | A 0.55 cqi `#CDB0FF` inner keyline (an edge, not a frame) | none | static |
| Rail | Vertical mono text along the right edge, `ERA STRAY KIDS · 2018 · BV1-1090`, 287 px and up | none | static |

- **Type:** name in Archivo weight 760 at width 125% (expanded), edition word at 125% width with .44em tracking (`E R A`).
- **Colours:** name `#F6F0FF`, edition and gem `#D3B8FF`, meta `#D8CAF4`.
- **Rarer than Holo at 105 px:** it is the only frameless photo (the biggest photo on the ladder), monochrome violet with a colour face, and it gets the toploader sleeve in the binder.

### Gold (UR, 1.2%): engraved gold

A thick gold frame engraved with a 6-strand guilloche braid that follows the frame, with notched window corners like a certificate and a black enamel plate with a foil-stamped name. The photo gets a light warm tone. Gold metal appears on this edition only.

| Layer | What and how | Light and tilt | Cost |
|---|---|---|---|
| Metal | 132 degree ramp `#7A5512` `#E6C16A` `#FFF0C0` `#C4953A` `#F4D689` `#9A6D1C` `#F0D186` `#7E5914` | none | static |
| Glitter | Canvas specks at .55 | none | static |
| Guilloche, dark | SVG braid, `rgba(74,46,6,.62)`, 0.16 units, plus two plain rules | none | static |
| Guilloche, light | The same braid offset by -0.18 units, `rgba(255,248,214,.85)` | opacity .35 + .55 x lx (the emboss swaps sides with the lean) | moving, in a masked group (frame ring) |
| Mirror sweep | A narrow band with a 1.0 core | x 60, y 20 cqi; opacity .22 + .78 x on | moving, same group |
| Bevel | A notched ring `#FFF6D6` / `#6E4B0E` / `#FFE7A6` / `#5B3D0A` | none | static |
| Window | Inset 8.5 cqi on the sides and top, 6.6 cqi at the bottom (round 2), 3.4 cqi notches (a CSS mask, painted once); crop x1.12; photo `sepia(.24) saturate(1.12) contrast(1.05) brightness(1.03)` | none | static |
| Plate | Black enamel `#1B150B` to `#080604`, `#E9C66E` top rule, inner hairline (287 px and up), notched corners; 31.5 cqi tall (37 cqi at 150 to 286 px) | none | static |

- **Colours:**
  - name: gradient `#FFF5D0` / `#F6D27A` / `#D49A2C` / `#F7D98E` with a 0.25 cqi drop shadow;
  - edition word: `#F3C95E`;
  - gem: gradient `#FFF3C4` to `#B07A12`;
  - meta: `#E3D1A2`.
- **The gold toning test:** a full gold duotone makes the 95 px card read gold even when blurred, but it kills the photo; a light warm tone keeps skin natural and adds warmth. The frame already reads unmistakably gold at 36 px, so I kept the light tone.

### Full Art (L, 0.3%): borderless prism stage

> **Round 2:** the "Photo group" ripple rings and the "Lit rings" rows below are replaced by A's aura rings (visible at rest), the spotlight beam and the three prism flares, and the falloff is now .55. See "Round 2", fix 3. The rest of this section (rim, edge light, floating frame, glass plate, type) is unchanged.

The idol stands in a spotlight inside a crystal block:
- a spectral rim, and the rainbow edge light refracting into the photo's edges;
- a dark cinematic falloff around the subject;
- an engraved ripple texture that radiates from the idol's face and lights up in rainbow only where the light passes;
- a floating hairline frame that the head breaks in front of;
- a floating glass plate.

Depth comes from parallax: the photo sinks, while the frame, the plate and the glare rise.

| Layer | What and how | Light and tilt | Cost |
|---|---|---|---|
| Rim | Conic `#FF4F8B` `#FF9F45` `#FFE45C` `#6BF59A` `#44D4FF` `#6E7DFF` `#C46BFF`, shown as a 1.6 cqi border (2 px minimum in the binder) | spins in 8 s on the live card only (`will-change`); static below 150 px and under reduced motion | moving (one rotating layer) |
| Photo group | Photo at x1.05 with `contrast(1.05) saturate(1.08)`; spotlight falloff to `rgba(10,6,22,.78)` plus a top shade; static ripple rings (pink, amber, green, cyan, violet, white at .3, period 7.8 cqi) only outside a wide aura ellipse | the whole group moves -2.6 x lx, -2.4 x ly cqi (sinks) | moving, everything inside painted once |
| Lit rings | The ring pattern plus the face-safe ellipses as one static mask, over a sliding spectral band | the band slides; opacity on x .95 (invisible at rest) | masked group (no blend: alpha) |
| Edge light | 4 inset shadows: pink (left), cyan (right), yellow (top), violet (bottom) at about .5 | none | static |
| Floating frame | A 0.34 cqi `rgba(255,244,252,.78)` hairline with a pink glow, masked by a head ellipse so the hair passes in front of it | +2.6 x lx, +2.4 x ly cqi (rises) | moving, masked |
| Scrim, glass plate, type | Scrim to `rgba(6,4,12,.96)`; glass with a white .22 keyline | glass and type +1.5 cqi x light | moving |

- **Type:** name in Archivo weight 900 at width 64%, 1.14x the base size. The edition word is a pastel spectral gradient (`#FF9CC4` `#FFD884` `#A6F8C0` `#9ADCFF` `#D0B0FF`, darkest stop 9.8:1). The rate chip (`0.3%`, `#130F1E` on white) sits after the edition word, at 150 px and up.
- **What I dropped:** a giant name behind the head, which does not work with tight head-and-shoulders crops (the head fills the top), and rings at rest over the hair, which turned the face into an oval cut-out.

## Binder layout, ghosts, sleeve

- **At 95 to 149 px:**
  - name `max(11px, 11.6cqi)`, one line, clipped (never an ellipsis character);
  - edition word `max(9.5px, 10cqi)` with .07em tracking;
  - gem `max(14px, 14.7cqi)`;
  - no meta line, no rate chip, no Era rail.
  - Shadows stay within 4 px outside the card. Each edition keeps its frame, window and plate, so the silhouettes survive.
- **At 62 px:** a 9 px name and a 15 px gem chip (a 12 px glyph on a dark disc). **At 36 px:** a 13 px gem chip (a 10 px glyph with a 1 px dark outline).
- **Missing ghost (`owned: false`):**
  - the frame, rim and plate stay in full colour;
  - only the photo goes `grayscale(1) brightness(.75)`, under a faint diagonal hatch;
  - "Missing" appears in the plate: replacing the meta line at 150 px and up, and as a small pill above the name in the binder.
  - A missing Gold is an empty gold frame you want to fill (`shots/ghosts-105.png`).
- **Toploader sleeve (U1 proposal 9):** shown on the gallery's binder page as a page-level wrapper for owned Era and up: a clear edge, an inner highlight and a 2 px lift. It is static.

## The back

- **Design:**
  - an ink-violet back (`#2A1E5C` / `#171134` / `#0D0A1E`) with a fine diamond lattice and faint rays;
  - a silver double frame and pink `#FF5C98` corner brackets;
  - a central seal: the Bunnyverse rabbit (the real mascot file) inside a ring of engraved mono text, "Bunnyverse · KpopCards · Collector series 01";
  - the wordmark KPOP`CARDS` (Archivo weight 880, width 118%) with "Series 01 · BV1" under it.
- **Nothing Pokemon-like:** no swirl and no ball.
- **`tell`:** an edge light in the edition colour, inside the card plus at most 3 px outside: Holo `#7CC8FF`, Era `#CDA8FF`, Gold `#F6D27A`, Full Art spectral. On a live back it adds a glint every 2.6 s.
- **Below 150 px:** the ring text, the set line and the corners drop.

## Fonts

All are local woff2 files in `B/fonts/`, copied from the kit:
- **Archivo** (Omnibus-Type, variable width 62 to 125% and weight), SIL Open Font License 1.1. Used for names, edition words and the back wordmark.
- **Martian Mono** (Evil Martians, variable width), SIL OFL 1.1. Used for meta lines, the rate chip, the Era rail and the back ring.
- **DM Sans** (Colophon / Google), SIL OFL 1.1. Used for the gallery UI.

## Silhouette rule and ladder

- **The test:** the four same-photo editions (Felix in Standard, Stage, Holo and Gold) at 95 px with a 2 px blur, in `shots/silhouette-blur2px.png`. They sort at a glance:
  - Standard: an ivory frame with a light strip.
  - Stage: a silver frame with a dark slanted plate on a mint edge.
  - Holo: a dark navy body around an arch, with a rainbow corner.
  - Gold: a thick gold frame with a black plate.
- **All three U1 variables change:**
  - frame: paper 4.6, steel 5.5, foil 7, gold 8.5 cqi (round 2);
  - crop: x1.00, x1.13, x1.18, x1.12 (round 2);
  - plate shape: a strip, a slanted bar, a scrim inside the arch, a notched enamel cartouche.
- **Exclusive colours:** gold metal appears on Gold only (the Gold tell on the back is that card's own back). The rainbow rim appears on Full Art only; Holo's rainbow lives inside the dots and never runs as a continuous rim.

## Legibility, measured

- **Method:** each edition rendered with the two hardest photos: Winter (the lightest) and Felix (a white shirt under the plate). I hid the type, took the 95th-percentile luminance of the background inside each text box, and compared it with the text colour. Gradient text uses its darkest stop. Script: `work_b/legib.mjs`, outside this folder.
- **Requirements:** text at least 4.5:1, gem at least 3:1.

| Width | Name (minimum size, worst contrast) | Edition word | Gem | Group / meta | U1 minimums |
|---|---|---|---|---|---|
| 36 | hidden | hidden | 13 px chip (10 px glyph), dark disc and outline | hidden | gem 10 px, outline: met |
| 62 | 9 px, 7.4:1 (Gold) | hidden | 15 px chip (12 px glyph) on a dark disc | hidden | name 9, gem 12: met |
| 105 | 12.2 px, 7.5:1 | 10.5 px, 7.7:1 | 15.4 px, 3.7:1 (Standard) | hidden | 11 / 9.5 / 14: met |
| 150 | 17.1 px (Era), 7.5:1 | 10.5 px, 7.8:1 | 14 px, 3.7:1 | 9.5 px, 5.1:1 | 13 / 10.5 / 14 / 9.5: met |
| 287 | 32.7 px, 7.6:1 | 14.3 px, 7.8:1 | 20.1 px, 3.7:1 | 11.2 px, 5.1:1 | 24 / 13 / 18 / 11: met |
| 360 | 41.0 px, 7.6:1 | 18 px, 7.8:1 | 25.2 px, 3.7:1 | 14.0 px, 5.1:1 | 30 / 16 / 22 / 13: met |

- **Weakest items:** the worst cases are the Standard grey gem on ivory (3.7:1) and the Standard meta (5.1:1). Every dark-plate edition is above 7.4:1.
- **Faces stay clean:** no text, number or foil sits on a face at any size.

## Performance

- **Command:** `node tools/shoot.mjs --root W --page "design/cards/B/index.html?<q>&auto=1" --cpu 4 --fps 3000`, at 390 x 844, dpr 1. That is the brief's command.
- **How I report it:** the medians of 5 runs.
- **Why the ranges are wide:** the box has 2 cores with a load average of 3 to 4.4 from the other agents' Chromium runs, so a single run swings by 30 fps.
- **One important caveat:** headless Chromium composites in software. Every layer, mask pass and blend is drawn by the CPU, which a phone's GPU does for almost nothing.

| Case | Median fps (min to max) | Median worst frame |
|---|---|---|
| (a) one live 360 px Full Art, `?solo=L&auto=1` | 59.2 (27.9 to 60.3) in the last set; earlier sets 41.6 and 36.2 under heavier load; 48.6 at dpr 2 | 33 ms |
| (b) one live Holo, `?solo=R&auto=1`, with its plus-lighter layer | 47.3 (42.7 to 49.6) in the last set; 58.2 (45.9 to 59.8) in the previous set; 59.7 at dpr 2 | 33 to 50 ms |
| (b') the same Holo, alpha fallback (`blend:false`) | 54.8 (48.6 to 59.1) | 33 ms |
| (c) the binder page, `?view=binder&auto=1` (9 cards, nothing live) | 60.3 (60.1 to 60.4) in every set | 16.8 ms |

**Trace of one live Full Art** (4x CPU throttle, about 2 s):
- Main thread: about 5 ms per frame, of which style is about 1.7 ms.
- Rasterization: none per frame.
- The rest is the software compositor drawing quads (about 12 ms per frame, 6 render passes).

**What fixed it, from 30 fps (Holo) and 13 fps (Full Art) under the same throttle:**
1. Light variables on moving layers only, registered as non-inherited.
2. No `var()` inside any image value. Masks and band gradients are baked inline.
3. One static mask over a sliding gradient, in place of two nested moving masks.
4. The frame foil collected into one masked group above the static content, so the window, plate and type paint together.
5. The lightstick dots as a canvas bitmap, not 80 dashed SVG circles (which re-rasterized at 30 ms per frame under the 3D lean).
6. The Full Art photo push-in and the Full Art blend dropped: the blend cost about 15 fps for almost no visible gain on dark rings.

**The binder budget:**
- No animation, no blend and no `will-change`.
- Masks only on static layers, which are painted once.
- The Full Art rim does not spin below 150 px.

**The one exception:** `mix-blend-mode: plus-lighter` on the live Holo's photo foil (one layer, one focused card). The alpha fallback is the same layer without the blend (`opts.blend === false`), and it is what grid cards always use.

## Reduced motion

- **Triggers:** under `html.rm` or `prefers-reduced-motion`, `attachTilt` returns a no-op and all animation stops (the rim spin and the back glint).
- **What remains:** every card shows its designed rest look. The Holo wave sits in two corners, the Gold sweep half-lit and the Era glow at rest, so rarity still reads without motion.
- **Verified:** live Full Art under emulated reduced motion: no rim animation and no tilt. `?still=1` builds the gallery with no live cards.

## Gallery and screenshots

`index.html` shows:
- the six editions at 360 px, live;
- the six at 287, 150, 105, 62 and 36 px;
- the back at 287 and 150 px, plus the four tells;
- the 3 x 3 binder page at 95 px, with two missing pockets and sleeves;
- the four same-photo editions, sharp and blurred;
- the missing ghosts;
- the photo credits.

**Query parameters:**
- `?auto=1`: a slow light loop on every live card.
- `?still=1`: reduced motion.
- `?solo=R` (or another code): one live card, for perf tests.
- `?view=binder`: the binder page alone, at 390 px.

**Screenshots** are regenerated with `node shoot-b.mjs all` (sets: gallery, lights, binder, silhouette, strip, sequence):
- `gallery-1440x2200.png`, `gallery-full.png`;
- `lights-<code>.png` (each at rest, top-left, centre and bottom-right) and the single frames `light-*.png`;
- `binder-390x844-dpr2.png`, `silhouette-sharp.png`, `silhouette-blur2px.png`;
- `before-after.png`, `motion-R.png`, `motion-L.png`;
- `sizes-matrix.png`, `reveal-287.png`, `backs.png`, `ghosts-105.png`.

## With more time

1. **Real-phone measurement:** a mid Android (Mali-G57 class) over remote debugging, instead of a software compositor on a loaded 2-core box.
2. **A WebGL canvas for the one focused card**, with this CSS as the fallback: per-pixel thin-film colour for the Holo dots and a normal-mapped guilloche for Gold, so the engraving catches light line by line. I did not build it, because the CSS path already meets the brief and a second renderer doubles the testing.
3. **Era selective colour from a real subject outline** instead of an ellipse (see the proposals). Today, hair and collar edges near the face sit in a soft transition.
4. **Panoramas, group cards and event cards without a photo**, drawn in these frames. I did not test them; the kit's drawn fallback would need a pass per edition.
5. **Sound and haptics per material** with D2: a paper tick, a steel ring, a crowd swell for the Holo wave, an ink whisper, a gold chime, and a prism shimmer for the Full Art.
6. **Felix's source photo shows a fashion brand's backdrop logo.** We do not draw it, but the owner may prefer a crop or a different photo.

## Proposals that need new data (not used by the module)

1. **A face box per photo:** the face and head rectangles in the photo's own coordinates, in the file name or a JSON field. It would replace the generic portrait model that maps the focal point to a face, neck and head, and make every foil mask exact for wide shots, side poses and group photos. The work is a one-time pass over the catalogue (manual or a face detector offline).
2. **A subject matte per Full Art and Era photo:** a derived PNG alpha, which CC BY allows as an adaptation with credit. It would allow a true frame break (the head over the rim on the Full Art) and an exact selective-colour cut on Era.
3. **`photo_year` on the face:** it exists in `photos.json` but not in the product's `SlimCard`. Era could print "Era 2024" (the photo's year) on its rail instead of the debut year.
4. **Print number and owner count (U1 17 and 18) on the back:** the back has room under the seal for "Print #12 · Owned by 3". It needs the per-copy sequence and the nightly count.
