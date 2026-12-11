# R1: How the best card games make cards look valuable and pulls exciting

Research agent R1, KpopCards DESIGN-2, 10 Dec 2026. Pokemon TCG Pocket is covered by another agent and appears here only for comparison.

**Method.** Claims come from pages read with WebFetch (section 8) unless marked **(unverified)** (search snippet or prior knowledge). Every recipe is a technique to write from scratch, never code, texture or trade dress to copy.

**The short version.**
- Our six editions already use a ladder players know (silver, green, blue, violet, gold, rainbow). What is missing is a change of **material** per rung. Today Holo, Era and Full Art share one foil layer (`kpopcards.css` line 275), so the rungs differ mostly by frame colour.
- Games that make owners invest add **one new visible property per rung** (Marvel Snap: frame break, 3D, animation, shiny logo, animated border) and keep the top scarce: "When everything is special, nothing is" (Rhystic Studies).
- The best pulls are announced **before** the face shows, by colour on the pack or the card back. The tell never lies downward.
- Value is also **information**: numbers, counts, dates, badges. Several need no new data.

---

## 1. Rarity signalling systems

| Game | Ladder, low to high | Carrier |
|---|---|---|
| Hearthstone | none, blue (rare), purple (epic), orange (legendary) glow on the face-down card; quality on top: golden, signature, diamond | glow, then finish |
| Marvel Snap | grey, green, blue, purple, orange, red, infinity border; each step adds an effect | border + effect |
| Gods Unchained | gem grey, blue, purple, yellow, red (rarity); separate quality ladder plain, meteorite, shadow, gold, diamond | gem + finish |
| Master Duel | N grey, R blue, SR orange, UR purple; finish Basic, Glossy (silver border, holo glow), Royal (rainbow border, prismatic foil over the whole card, 1% of SR and UR) | gem + finish |
| Shadowverse Worlds Beyond | bronze 67.44%, silver 25%, gold 6%, legendary 1.5%; "premium" animated is a separate 8% roll per card | metal |
| Riftbound (Riot, paper) | bronze frame + circle gem, silver + triangle, gold full-art foil + square, minimal gold frame + pentagon, alt art + hexagon | metal + gem sides |
| Sorare | white, yellow (max 1,000 per player per season), red (100), blue (10), black and gold (1) | colour = supply |
| NBA Top Shot | Common (10,000+), Rare (500 to 2,022, neon corners), Legendary (up to 125, neon all around), Ultimate (10 or fewer) | frame light + supply |
| Gacha (Genshin, Star Rail, Wuthering Waves) | blue, purple, gold, rainbow | light colour |
| SuperStar SMTOWN (Dalcomsoft) | letter grades C, B, A, S, R ("Royal") | letter |

**Which ladders read instantly, and why.**
1. **Metals need no teaching.** Bronze, silver, gold are medals. Shadowverse and Riftbound lean on that for their first three rungs.
2. **The gamer ladder (blue < purple < orange/gold) is learned through gacha,** and our teen audience knows it. It is not universal: Master Duel puts orange *below* purple and Sorare puts blue *above* red. Our order (green, blue, violet, gold, rainbow) matches the majority. Keep it, and never break it on one screen.
3. **Shape beats hue at small size and for colour-blind players.** Riftbound adds one polygon side per rung (circle, triangle, square, pentagon, hexagon). Our gem shapes already do this. Keep them as the main 105 px signal.
4. **Finish beats hue.** Duel Links describes Glossy as "no rainbow, just a white shine" and Prismatic as rainbow. A white shine reads "nicer", rainbow reads "rare", metal reads "valuable". People decode material faster than a hex value.
5. **Identity colour must not collide with rarity colour.** Gods Unchained's redesign separated god colour from quality colour so Deception purple and Shadow purple stopped clashing. For us: no group or concept accent may use the edition hues on a frame or gem.
6. **Supply as a rung** (Sorare, Top Shot): the number itself ("1 of 10") is the badge.

**Our diagnosis:** the ladder is right, the materials are not. Holo, Era and Full Art share one rainbow `color-dodge` stripe; Standard and Stage are both "photo + thin frame"; only Gold changes material, and Gold is the edition people like.

---

## 2. Finishes catalogue

**Shared rig (ours).** Card (rotateX/Y from tilt) > photo > finish layer, oversized (inset -40%), moved by `translate3d` at speed k > static `mask-image` limiting where it shows > glare (soft white radial) at about 2k > frame and type. **Two speeds** (pattern slower than glare) make flat colour read as foil. Grid and opening: alpha gradients only. Focused card only: one blend layer (`color-dodge` or `plus-lighter`) as the measured exception, alpha fallback. Textures drawn once on a canvas at load (256 px tiles) as data URIs. No live SVG filter on a moving layer: `feTurbulence` is computed on the fly and octaves cost CPU (Loke).

**Cost key.** Cheap: static gradients, static mask, transform only. Medium: one extra layer, one baked texture, or per-frame variables on one card. Expensive: blend modes, live filters, per-frame canvas, video.

**Holofoil (rainbow).** Looks: spectrum bands over silver, in a fine line grating. Tilt: bands slide and change hue; a bright streak follows the light. Where: Snap "Foil" ("silvery, rainbow-toned background"), LoR Prismatic ("a sheen to their artwork" and "subtle animation reminiscent of a physical holographic foil card"), MTGO's shader modelled on thin-film interference, K-pop holo photocards. Phone: spectrum `repeating-linear-gradient` at 110 to 120 deg, period about 18% of card width, alpha .25 to .35, plus a 1.2 px line grating (white .08) so it reads as foil, not gradient; pattern ±12%, glare ±25%. Cheap at rest, medium while tilting.

**Reverse holo.** Looks: foil everywhere except the picture. Phone, for us: a static mask from the **focal point already in the file name** (`felix-stray-kids-s5-50-30` = x 50%, y 30%): a transparent ellipse about 36% by 26% of the card on the face, feathered 8%. Foil lives on hair, clothes and background, never on skin. Cheap. (The GPL poke-holo project also masks its foil: studied, not used.)

**Refractor / chrome.** Looks: almost normal "until light hits it", then one smooth rainbow sheen (Cardlines); Prizm "Silver" is the base rung. Tilt: one broad wash, no pattern. Phone: a spectrum compressed into 30% of a 300% layer at alpha .18 plus a strong specular streak. Cheap.

**Prism / tiled.** Looks: tiles that catch light one by one (Topps X-Fractor "checkerboard", Snap Prism "sharp-edged, reflective hexagons"). Tilt: tiles light in a wave. Phone: bake our own tile shape with a random hue per tile, twice with different seeds; cross-fade the two by tilt under a moving glare. Medium.

**Cracked ice.** Looks: shattered-glass facets of different brightness (Prizm and Donruss parallels) **(unverified)**. Tilt: facets flick. Phone: baked Voronoi, 40 to 60 cells, white at 0 to 30% alpha; two seeds counter-translated and cross-faded by tilt. Medium.

**Galaxy / cosmos.** Looks: nebula and star specks (MTG galaxy foil, "virtually identical to the 2nd Edition Pokemon holofoil"). Tilt: stars twinkle by parallax, nebula drifts slower. Phone: two baked star fields + two soft radial nebulae; stars move 1.5x. Medium. Suits a night-concept event card, not an edition.

**Etched gold / gilded metal.** Looks: metal only where printed (frame, name), engraved lines, grainy sparkle: MTG foil-etched and gilded (embossed gold frame), Snap Gold, Hearthstone golden border, Topps Superfractor ("gold circular or spiral-like pattern"). Tilt: a narrow highlight runs along the engraving; the photo never changes. Phone: the frame as its own layer, gold ramp `#7A5512 → #F6DA8C → #B8862A → #FFF1C2`, 0.6 px engraved lines at 45 deg (dark .12), our own ring pattern drawn once in SVG, specular band ±30% masked to the frame. Emboss with two 1 px text-shadows. Cheap to medium.

**Glitter / speckle / confetti.** Looks: separate sparkles (MTG confetti foil, Topps speckle, K-pop glitter PCs; Snap's Glimmer and Stardust flares are the particle version). Tilt: points blink. Phone: two sparse baked dot textures (about 120 dots of 1 to 2 px per 256 px tile, different seeds) moving in **opposite** directions ±8%; crossings brighten, so they twinkle for two transforms. Cheap. Real particles only in reveal moments.

**Textured / embossed.** Looks: raised lines visible from afar (MTG textured, raised gold stamp). Tilt: ridges lit on one side, dark on the other, swapping. Phone: the pattern twice, light and dark copies 1 px apart, cross-faded by tilt X. Cheap. Ideal for an embossed year.

**Lenticular.** Looks: two images that swap with angle, fine ridges (K-pop lenticular PCs). Tilt: a sharp flip with a few degrees of ghosting. Phone: image B opacity = smoothstep over -4 to +4 deg of tiltY; ridge overlay, 3 px period, white and black at .06; B offset 1 to 2 px for the ghost. With one photo: colour vs duotone "era poster" with the year, or wide vs tight crop on the focal point. Cheap.

**Animated.** Looks: the art moves. Hearthstone golden = "animated versions of the default illustrations"; Diamond = "completely new 3D animations" and more room for art; Snap Epic = "a subtle animation"; Shadowverse premium = an 8% roll; TCG Pocket immersive = a scene with music (comparison). Phone with stills: push-in on the focal point (scale 1.00 to 1.06 over 8 s, alternate), rising motes, a sweep every 4 s, an orbiting flare on the particle canvas. Focused card only. Medium.

**Frame break / 3D pop-out.** Looks: the subject steps out of the frame (Snap Uncommon), depth planes slide (Snap Rare; MTG Arena styles: "a parallax effect with extended artwork to give it a pseudo 3D animation"). Tilt: background slides against foreground. Phone: needs a **subject matte** per photo (new derived asset made offline; CC BY allows adaptations with credit, check each licence): background -k at scale 1.1, cut-out +k overlapping the top frame by 4 to 6%. Without a matte: photo vs frame-and-type parallax only (cheap). With matte: medium.

**Ink / monochrome.** Looks: black and white art (Snap Ink), "cinematic monochrome" on silver (MTG silverscreen). Phone: duotone baked once + silver line foil. Cheap. Natural fit for Era.

---

## 3. Value cues

| Cue | Seen in | Effect on value | What it needs in our data |
|---|---|---|---|
| Serial "007/299" | Prizm, Topps Chrome, Bunt (/5, /99) | Proves scarcity; a jersey-matching 077/299 sold for over USD 12,000 vs USD 3,550 typical | Per-copy sequence + print-run cap. **Proposal, heavy**: a cap ends the pull |
| Special-serial icons | Top Shot: jersey, #1, perfect-mint icons | Some copies beat others | Per-copy sequence. Ours: #1, last, "debut match" (#18 for a 2018 debut) |
| Owner count | Star Wars Card Trader card count ("15,000 copies" vs "100") | Rarity as a fact | Count per card. **New**, light |
| Pull order, no caps | Derived from serials | "You were the 12th to pull this" | Pull counter. **New**, light |
| Set number with total | Every TCG; Riftbound overnumbered (299+, never reprinted) | "1080/N" = a finite set; above N = outside it | **Have** N; renumbering Full Art: proposal |
| Rate on card | Ours (Full Art 0.3%); Top Shot edition sizes | Honest scarcity | **Have** for all editions |
| First copies | Top Shot Debut, Rookie Mint; Pokemon 1st Edition (unverified) | Early copies form a class | `yours.firstAt` (exists) + card release date |
| Context badges | Top Shot Rookie Year, MVP, Championship; Sorare Rookie | Story = value | "Rookie" when `photo_year - debut_year <= 1`: **have** |
| Parallels / rainbow | Prizm ladder (Red /299, Blue /199, Mojo /25, Gold /10, Black 1/1), Card Trader Blue/Orange/Pink variants | One picture, many finishes; owning all = a "rainbow" | Same photo in several editions. **Proposal** |
| Signed | Bunt digital autographs; Riftbound artist-signed overnumbers (1 in 10); K-pop fansign | Strongest cue | **Never fake an idol signature.** Engrave the photographer credit on the Full Art back |
| Time-limited | K-pop lucky draw, broadcast; Card Trader "Count Unlimited / Limited Time" | Scarcity by window | `available_from/to`; event kind exists |
| Provenance | Slab label: year, set, number, variation, grade, cert | Identity | "Pulled 3 Dec 2026 · pack 41": **have** |
| Grade | PSA 10 sells 2 to 5x a PSA 9 | n/a digitally | Use the slab as framing only |

**What K-pop fans value** (Vice, Neokyo, KollectPop, NC K-pop Hive): limited availability, "the single biggest factor"; event-only cards (lucky draw USD 20 to 400+) over album pulls (USD 2 to 15); selfies over concept shots, and "unusual shots are even more coveted"; special finishes (holo, glitter, foil, lenticular) "can trade above standard album cards"; thick PVC lucky draws. Our "The moment" line and photo year are this kind of story.

---

## 4. Booster and pack design

**Materials.**
- Magic moved from see-through plastic to "opaque foiled plastic" from Fourth Edition: metallic film hides the contents and looks valuable.
- Both ends are heat-sealed ("crimping"). US and Belgian packs have vertical crimp ridges; Japanese packs have a grid seal and a looser wrapper. A notch in the crimp shows where to tear, and the back has a vertical fin seam **(unverified, common pillow-pack construction)**.
- Toppan's 2026 paper packs use aluminium vapour deposition for at least 98% light shielding and print with a metallic look: paper and metal together are now a real pack material.
- **Matte plus one metal reads premium.** MTG Arena's Golden Pack is a "black wrapper and gold Magic symbol". It comes from a 10-step meter, exactly like our every-10th Golden pack. Ours is a yellow gradient.

**Art direction.**
- Magic packs carry art from one of three to five cards of the set (Ice Age onwards). Sometimes they use promotional art that is on no card (Magic Origins). Logo-only packs (Homelands) were the exception.
- TCG Pocket packs show the set's headline character (comparison).
- K-pop albums give the native model for us. The concept carries through the package, photo book and cards. BTS's *The Most Beautiful Moment in Life* came as "four identical designs in different colors". **Versions in colourways** are what K-pop fans already collect.

**Premium packs.** Arena Golden Pack: all rare or mythic, black and gold. Master Duel and Shadowverse do not change the wrapper. They put a **gold or rainbow aura around the pack** before it opens.

**What makes a pack look cheap or AI-generated, mapped to ours.** The UI-slop checklists (Fountain Institute, ux-skill wiki) list these tells:
1. **Pink to purple to blue gradient over the whole face**, "the most recognizable AI tell". Ours is `#FF3E86 → #C55BFF → #4CC9FF` at 168 deg.
2. **Decorative sparkles.** Ours has four 4-point sparkles at random spots.
3. **Glow blob and halo ring** behind a centred hero. Ours has a ring behind the wordmark.
4. **Everything centred and symmetric.** Ours: a stacked heavy all-caps wordmark, then "ALL IDOLS" in tracked small caps, then "5 CARDS".
5. **One material everywhere.** No matte area, no metallic area, no print technique, no grain.
6. **No information layer.** Real packs carry series, set code, card count, age mark, legal and credit line, barcode block, batch code. Without them it reads as a mockup.
7. **UI details posing as print.** A dashed "tear here" line, perfectly regular stripes, "gradient borders meant to signal premium".

**Real packaging instead:** one flat ink plus one metallic ink, an asymmetric type grid, a huge set code, small print, a strong photo (duotone, credited) or pure typography, paper grain, crimp teeth with a notch, a seamed back, colourway versions.

---

## 5. Opening choreography

**Tells that announce rarity before the face.**

| Device | Game | What it tells |
|---|---|---|
| Aura around the pack, before opening | Master Duel (gold: high chance of SR+; rainbow: UR guaranteed), Shadowverse (gold or rainbow aura) | Best card in the pack |
| Promotion mid-opening | Master Duel: a plain pack can turn gold or rainbow (users say not always a guarantee). Wuthering Waves: colour fixed | Suspense vs trust |
| Light from above at the flip | Shadowverse: gold or rainbow light shining down | That card's tier |
| Card back colour | Master Duel: gold back = SR, blue-purple back = UR | Per card, before the flip |
| Glow on hover, player picks order | Hearthstone: blue, purple, orange; free flip order gives agency (PC Gamer) | Per card |
| Shaking cards | Master Duel: shake = SR or better | Per card |
| Count of strikes | Master Duel lightning, up to 3 bolts, the third red | Rising chance |
| Light colour in flight | Genshin star; Star Rail door blue, purple, gold, rainbow ticket trail | Pull tier |
| Music change | Star Rail: players listen for "the four-star song or the five-star victory fanfare" | Strongest single tell |
| Card turns after the reveal | Master Duel: a finish card rotates once all are shown | Finish, after the fact |

**Escalation for the rarest** (synthesis): pack colour, back colour, a delay (charge), slow-motion flip, flash plus music change, then **the card does something no other card does** (3D, animation, takeover), and it can be **replayed** (TCG Pocket immersive replay, comparison). Bunt sells "the slow-reveal of a rare hit".

**Timings.**
- Hearthstone keeps a pack short because people open many; PC Gamer puts the sweet spot at about two seconds.
- A gacha reveal lasts "under three seconds" and slows at the flash.
- Star Rail's full warp is about 10 s.
- Our v7 shows each card at C 0.89 s, U 0.97, R 1.25, SR 1.76, UR 2.89, L about 4.0 s, plus 1.12 s from tear to card 1. An all-low pack is about 6 to 7 s with swipes (estimate). **Budget:** everyday pack at most 6 s; Gold adds at most 3 s; Full Art adds at most 5 s, and the Full Art moment is replayable from the card page.

**Skip and speed.**
- Hearthstone Mass Pack Opening: 5 or more packs, up to 40 at once; "highlights" revealed one by one or all at once, then a full summary.
- For us: "Open 5" plays only Holo and up as moments; every other card goes straight to the summary. Keep hold-to-speed x3. From Era up, a tap only finishes the moment (v7).

**Honesty rules for a teen audience.**
- A tell must never promise more than the pack holds. A promotion may go up only when the result is really higher.
- No slot-reel "near miss" scroll: PC Gamer ties CS:GO's case scroll to the gambling near-miss effect.

**Sound and haptics.**
- TCG Pocket matched the real tear sound (comparison).
- One growing motif: Standard 1 note, Stage 2, Holo 3 + shimmer, Era 4 + low pad, Gold key change + fanfare, Full Art fanfare + long pad. The music change is the tell, as in Star Rail.
- `navigator.vibrate` works on Android only (v7 spec).
- iOS gyroscope tilt needs `DeviceOrientationEvent.requestPermission()` from a user gesture: ask on the first pack tap.

---

## 6. Collection display

- **K-pop binder grammar.** 2, 4 or 9-pocket pages, A4 or A5, collect books, acrylic boxes. Format matters: mini photocards have lower value because they don't fit standard storage. Keep one card ratio everywhere.
- **Display is self-expression.** Toploaders get letter stickers, labels coloured to the member's palette, decoden clay and resin charms (Envi). The MyBias app sells binder covers with "images, text, and stickers", charms and shareable pages.
- **Completion as a reward.**
  - SuperStar's Card Book is "very much like a Pokedex": it records the **highest grade ever obtained**, and the entry stays after the card is used or sold.
  - Star Wars Card Trader pays 500 to 10,000 credits per completed set, plus an Award card.
  - Bunt gives award cards, and Fire Boost cards for completing every weekly insert.
  - Hearthstone gives a Diamond card for collecting every legendary of an expansion.
  - TCG Pocket gave an immersive card as a set reward (comparison).
- **Duplicate sinks that build value.**
  - Gods Unchained fuses 5 copies into 1 of the next quality (meteorite to shadow to gold to diamond).
  - Bunt fuses 5, 10 or 20 Gold parallels into inserts.
  - Marvel Snap spends boosters and credits to add effects to the card you own (frame break +1 Collection Level, up to animated border +8 and infinity +10). After infinity, a split restarts the card with a random finish and flare (27 finishes, 45 flares; Black the rarest colour).
- **Showing off.** Top Shot badges, Snap's Collection Level, slab labels, Prizm "rainbows" (every colour of one card).

---

## 7. The 12 recommendations, ranked by impact

**1. One material per edition (the material ladder).** *Refs:* Snap upgrade path, Duel Links Glossy then Prismatic, Hearthstone golden, MTG gilded and foil-etched, Prizm base vs Silver.
- *Standard:* matte paper. Baked paper grain at 3% alpha, a 1 px warm-white keyline, no foil, a faint satin sheen (one wide white band at alpha .06).
- *Stage:* gloss. A white-only specular band (no rainbow), plus the existing stage beams.
- *Holo:* true rainbow holofoil (recommendation 2).
- *Era:* print technique. Duotone ink finish with lenticular flip to colour; the year embossed big; event + year printed (the Moment data exists).
- *Gold:* metal. Engraved gold frame plate, foil-stamped name, our own guilloche ring, highlight on the frame only.
- *Full Art:* borderless prism. Photo to the edge, tiled prism on the background via the face-safe mask, parallax depth, rainbow edge light.

*Data:* none.

**2. Rebuild the Holo as a real holo.** *Refs:* LoR Prismatic, MTGO thin-film shader, K-pop holo PCs, reverse holo.
- Spectrum bands plus a fine line grating, two speeds (pattern ±12%, glare ±25%).
- Two counter-moving glitter layers.
- Face-safe mask from the focal point, so skin stays clean and the foil lives on hair and background.
- At rest in the binder: a frozen diagonal rainbow band + glitter, still readable at 105 px.
- Focused card only: allow one `color-dodge` foil layer (measured exception, alpha fallback).

*Data:* none (focal point is in the file name).

**3. Redesign the pack as a real object; Golden becomes black and gold.** *Refs:* MTG wrappers and crimps, Toppan metallised paper, Arena Golden Pack, K-pop album versions, section 4.
- Front: matte paper body in one flat ink, one metallic band carrying a huge "BV1" set code and "Series 01".
- An asymmetric type grid; small print (card count, odds link, age mark, photo credit).
- Real crimp teeth with a tear notch; a back face with a seam.
- Three colourway versions (for example ink, cream, red) like album versions.
- Golden pack: matte black, gold foil set code, no gradient, no sparkles.

*Data:* none.

**4. Honest rarity tells on the pack and the card back.** *Refs:* Master Duel, Shadowverse, Hearthstone glow, Star Rail, Wuthering Waves fixed colour.
- Pack aura for Gold and Full Art (exists as `warnLevel`).
- Card backs get edge light in the edition colour: none for Standard and Stage, a cool blue edge for Holo, violet for Era, gold for Gold, rainbow for Full Art.
- At most one upward promotion per pack (for example a gold edge that turns rainbow), only when true.

*Data:* none.

**5. Full Art gets the full Snap stack, and it can be replayed.** *Refs:* Snap tiers, Hearthstone Diamond, TCG Pocket immersive replay (comparison).
- Borderless photo; parallax depth (photo vs type, or a subject matte if the owner approves that derived asset).
- Slow push-in on the focal point, an orbiting flare, an animated rainbow edge.
- "Replay the moment" button on the card page (the v7 takeover, name typing in).

*Data:* none; a subject matte per Full Art photo is an optional new asset.

**6. A collector line on every card.** *Refs:* set totals, Riftbound overnumbered, Top Shot badges, Sorare rookie label.
- Show `BV1 · 1080/N` (N = the set size) instead of `1080`.
- Show the rate on Gold and Full Art (the rate exists for all).
- A "Rookie" badge when the photo is from the debut year or the next one (`photo_year - debut_year <= 1`).
- Proposal: number Full Arts above the set total (N+1 and up) so they read as "outside the set".

*Data:* have; renumbering is a proposal.

**7. Owner count and pull order.** *Refs:* Card Trader card count, Top Shot serial icons, Prizm jersey-match premium.
- On the card page: "Pulled by 37 collectors. You were #12."
- Icons for #1, for the last pull of a season, and for "debut match" (pull number = last two digits of the debut year).
- No supply caps in a free game.

*Data:* **new**: a per-card pull counter and a per-copy pull number.

**8. The card page as a case with a label (value framing).** *Refs:* graded slabs, toploaders.
- Gold and Full Art open inside a clear case: 2 px clear rim, inner shadow, and a label strip above the card.
- Label: name, group, `BV1 · 1080/N`, edition, "Pulled 3 Dec 2026 · pack 41", owner count, photo credit.
- Lower editions get a soft sleeve (lighter rim).
- Generic case: no grader's label layout or colours.

*Data:* have, except the owner count (rec 7).

**9. A "Glow-up" path for duplicates.** *Refs:* Marvel Snap upgrades, Gods Unchained 5 to 1 fusing, Bunt fusion.
- Shards from copies buy cosmetic levels on a card you own: level 1 edge light, level 2 parallax depth, level 3 animated sheen.
- Shown as 1 to 3 small pips next to the gem, never changing the edition name.
- Copies get a purpose beyond packs and crafting; owners get something to invest in.

*Data:* **new**: a per-card upgrade level; shard prices need C3-style simulation.

**10. Binder that shows off the best copy and rewards pages.** *Refs:* SuperStar Card Book, Card Trader awards, Hearthstone Diamond for a full set.
- Each slot shows the highest edition owned with its rest-pose finish (static, cheap).
- Page progress "7/9".
- A completed page gets a foil-stamped header and a one-time reward.
- Remember the highest edition ever owned, so recycling never feels like loss.

*Data:* the reward is new content; the display needs none.

**11. Toploader showcase with stickers, shareable.** *Refs:* K-pop toploader deco, MyBias binder covers and charms, C2's "choose your 3 toploaders".
- Three player-chosen showcase slots.
- An original sticker sheet (stars, bows, hearts, letters in our own drawing) placed by drag.
- A share image at 1080 x 1350 with the credit line.

*Data:* **new**: showcase slots + sticker ids and positions per slot.

**12. Timing budget, highlight-only mass opening, sound motifs.** *Refs:* Hearthstone 2 s and Mass Pack Opening, gacha under 3 s, Star Rail music tell.
- Everyday pack at most 6 s.
- "Open 5" plays only Holo and up as moments.
- One motif per edition, with a key change from Gold.

*Data:* none.

**Not recommended:**
- hard print-run caps (lock-out in a free game);
- any fake signature;
- slot-reel near-miss scrolls;
- tells that can downgrade;
- more than one blend layer on any card;
- live SVG filters in the grid.

---

## 8. Sources

Marvel Snap
- https://snap.fan/news/infinity-splits-and-frame-breaks/
- https://marvelsnapzone.com/infinity-splits/
- https://marvelsnap.com/?p=90082
- https://ratake.pages.dev/9q6rpc8 (mirror of attackofthefanboy.com "Marvel Snap Upgrade Tiers Explained")
- https://www.marvel.com/articles/games/inside-the-art-of-marvel-snap
- https://snap.fan/news/art-in-marvel-snap/

Hearthstone
- https://hearthstone.wiki.gg/wiki/Card_pack
- https://hearthstone.wiki.gg/wiki/Quality
- https://hearthstone.blizzard.com/en-us/news/23999067
- https://www.pcgamer.com/behind-the-addictive-psychology-and-seductive-art-of-loot-boxes/

Yu-Gi-Oh
- https://outof.games/realms/yugioh/guides/137-everything-you-need-to-know-about-crafting-cards-in-yu-gi-oh-master-duel/
- https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/YuGiOhMasterDuel
- https://appmedia.jp/?p=27502704
- https://gameplay.tips/guides/6524-yu-gi-oh-duel-links.html
- https://yugipedia.com/wiki/Prismatic_Secret_Rare
- https://jialiang.github.io/ygo-ocg-secret-rare

Magic
- https://mtg.wiki/page/Foil
- https://mtg.wiki/page/Pack
- https://www.mtgo.com/news/new-foil-effects
- https://mtgazone.com/mtg-arena-cosmetics-guide/
- https://magic.wizards.com/en/news/mtg-arena/introducing-mtg-arena-golden-packs
- https://rhysticstudies.substack.com/p/the-glimmer-25-years-of-foil-magic
- https://magicuntapped.com/index.php/articles/the-history-of-the-look-of-magic-the-gathering-booster-packs-part-i

Riot, Shadowverse, Gods Unchained
- https://outof.games/legends-of-runeterra/guides/74-everything-you-need-to-know-about-runeterras-prismatic-cards/
- https://support.riotgames.com/en-us/legends-of-runeterra/store/lets-talk-about-opening-vaults
- https://playriftbound.com/en-us/news/announcements/collectability-in-riftbound-origins/
- https://store.epicgames.com/news/shadowverse-worlds-beyond-beginners-guide-9-tips-to-get-the-most-out-of-this-anime-ccg
- https://gamewith.net/shadowverse-wb/68482
- https://portal.godsunchained.com/blog/gods-unchained-cards-and-sets
- https://portal.godsunchained.com/blog/new-card-fronts
- https://portal.godsunchained.com/blog/shine-fusing-feature
- https://blog.godsunchained.com/2020/07/21/update-024-a-new-dimension/

Digital scarcity apps
- https://beckett.com/news/the-continued-evolution-of-topps-bunt
- https://www.si.com/collectibles/5-reasons-every-collector-should-try-topps-bunt
- https://comicsalliance.com/star-wars-card-trader-topps-interview/
- https://axebps-redlib.hf.space/r/starwarstrader/wiki/faq (mirror of the r/starwarstrader FAQ)
- https://help.sorare.com/hc/en-us/articles/4406429217053-What-are-Pro-Cards
- https://www.fantasyfootballscout.co.uk/2022/10/16/the-beginners-guide-to-sorare-cards/
- https://medium.com/sorare/sorare-card-design-2-0-how-3d-football-cards-came-to-life-27a1df9ea22b
- https://support.nbatopshot.com/hc/en-us/articles/4404373783827
- https://support.nbatopshot.com/hc/en-us/articles/4403415737363
- https://blog.nbatopshot.com/posts/nba-top-shot-rarity-blog

Physical cards and slabs
- https://www.si.com/collectibles/inside-the-hobby/do-serial-numbers-really-affect-sports-card-values
- https://thecardshopfinder.com/guides/card-brands/parallels-and-refractors-explained/
- https://cardlines.com/topps-refractors-guide/
- https://www.prizepicks.com/playbook-article/what-is-a-slab-graded-vs-raw-cards-explained
- https://www.packagingeurope.com/light-shielding-paper-pillow-packs-hide-rare-trading-cards-before-opening/

K-pop
- https://kollectpop.com/guides/photocard-types
- https://neokyo.com/blog/kpop-photocards/
- https://www.vice.com/en/article/what-kpop-photocard-why-collect-price-expensive
- https://nckpophive.substack.com/p/a-guide-to-photocards
- https://envimedia.co/envi-finds-k-pop-toploader-tools-and-decorations/
- https://philstarlife.com/geeky/503212-why-kpop-fans-go-crazy-over-collecting-photocards
- https://eyeondesign.aiga.org/cd-sales-are-booming-in-the-k-pop-industry-where-packaging-design-takes-center-stage/
- https://redlib.ssps.io/r/superstarsmtown/wiki/guide (mirror of the r/superstarsmtown guide)
- https://apps.apple.com/us/app/id1498643955 (PICKIT)
- https://apps.apple.com/us/app/id6757620282 (MyBias)
- https://welcon.kocca.kr/en/directory/content/poca-kpop-photocard-random-pack--10773

Gacha
- https://hostedgg.com/blog/gacha-pull-reveal-color-culture
- https://www.ginx.tv/en/4-star-5-star-warp-animation-differences
- https://pcgamer.com/honkai-star-rails-gacha-animations-have-no-right-to-go-this-hard
- https://genshin-impact.fandom.com/wiki/Wish
- https://vip-develop.destructoid.com/?p=583729
- https://samurai-gamers.com/wuthering-waves/wuwa-wish-rarity-indicator-guide/
- https://outof.games/news/9179-from-loot-boxes-to-bonus-rounds-how-games-build-anticipation-before-the-reward/

Design tells and web technique
- https://pages.thefountaininstitute.com/posts/7-tells-that-a-ui-is-ai-generated
- https://github.com/Laith0003/ux-skill/wiki/How-to-detect-AI-slop-in-your-design
- https://css-tricks.com/holographic-trading-card-effect/
- https://deepwiki.com/simeydotme/pokemon-cards-css (GPL project: described only, nothing used)
- https://loke-dev-lokedevs-projects.vercel.app/blog/svg-grain-textures-performance
- https://developer.mozilla.org/en-US/docs/Web/API/DeviceOrientationEvent/requestPermission_static

TCG Pocket (comparison only)
- https://bulbapedia.bulbagarden.net/wiki/Shiny_rare_(TCG_Pocket)
- https://pocketcards.net/blog/immersive-cards-3d-art-pokemon-tcg-pocket
- https://www.digitaltrends.com/gaming/pokemon-tcg-pocket-preview/
