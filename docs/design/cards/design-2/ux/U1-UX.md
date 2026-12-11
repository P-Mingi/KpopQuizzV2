# U1: value and rarity across the KpopCards loop

UX agent U1, DESIGN-2, 10 Dec 2026. Reference screen 390 x 844.

I read the code in `context/code/`, the current UI shots, about 40 v7 shots, the plan, C1 to C4, O1 and MOTION-SPEC. I also built two evidence screens with the kit and the real photos:
- `ux/work/binder.png`: a Stray Kids binder page, 95 px pockets.
- `ux/work/sizes.png`: the six editions at 105, 62 and 36 px.

I treat everything the plan has decided as done, and I only build on it.

The shipped opening is still v6, with two taps per card, and the plan ports v7. Where the two differ, I say which one I mean.

## 1. What works and must be kept

- **The gem shapes** (circle, diamond, 4-point star, 5-point star, crown, double sparkle): shape plus colour, colour-blind safe. The best rarity device in the game, only too small.
- **The v7 ladder of moments:** the charge grows with the edition (0, 0, 140, 420, 1000, 1200 ms), and from Era up a tap only finishes the moment. Rarity is felt before it is read.
- **The Full Art takeover** with the typed name and "0.3% of cards · 1 in 333": the one place that says in words how rare a card is.
- **The light flood (v7) takes the best card's colour** (`warnLevel`), so the pack never lies.
- **The edition ladder on the card page,** with ×copies per rung: a version checklist.
- **"The moment":** "Pulled on 3 Dec 2026, pack 41" (card-detail.tsx 76). The data for pride exists.
- **Gold and Full Art extras are never recycled** (binder-view.tsx 311), and **faces stay clean** (count, New, star and heart sit under the card).
- Honest odds, the pity counter, every tap honoured (StepRunner), reduced motion, aria labels that name the edition.

## 2. The problems, ranked by how much they hurt the value-and-rarity feeling

### P1. In the binder, the six editions collapse into one (binder, 95 to 108 px)
- **Evidence:**
  - `ux/work/binder.png` and `sizes.png`.
  - rules.ts 122-129: Standard, Stage, Holo and Gold of one idol all use photo 1, so four pockets show the same face, told apart by a 1 px keyline and a foil tint. Stage differs from Standard only by a green keyline.
  - Under 150 px the edition word is 8 px, the gem 10 px (kpopcards.css 807-810), the meta line hidden and the ERA word removed (614).
  - At 105 px the production Holo film (color-dodge, 275) reads as a pink and green stain on the face, not as foil.
- **Fix (cards):** each edition differs in silhouette, not only in an overlay: frame width and material, crop scale of the shared photo, plate shape. Gem 14 px and edition word 9.5 px at 105 px (section 4).

### P2. The reveal lets you feel the rarity but never says what it means (opening)
- **Evidence:** pack-opening.tsx 623: only Full Art gets a stamp with its odds; 628: the tag is the edition name only. In v7 (m-dups-07-card5-SR.png) the filled pink New chip is louder than the dark edition chip, whose Stage, Holo and Era gems print almost black. Nothing says "your first Gold", "your rarest card" or "rank 5 of 6".
- **Fix (pack):**
  - From Holo up, the line under the card reads "Gold · 5 of 6 · 1 in 83 cards": the edition chip filled in its colour, New a smaller outline chip after it.
  - One "first" line when true: "Your first Gold", "Your rarest card so far", "New best for ITZY".
  - Client only: opening-mount.tsx 83 applies the result before the opening renders, so snapshot the owned map before that line.

### P3. The summary talks about counts, and Open 5 is a flat wall (summary)
- **Evidence:** pack-opening.tsx 534: "4 new cards for your collection" even after a Full Art; "Best: Gold" is a small chip. In v6 the best card is held up only after "Reveal all" (`toSummary(false)` at 438 leaves `summarySpot` false, 305); v7 fixes this for one pack. Open 5 (m-multi-06-summary.png): 25 equal cards at 62 px, rarity by frame only.
- **Fix (pack):** when the best card is Holo or better, the headline names it: "Gold: Yeji, ITZY", then "Your 2nd Gold · 1 in 83 cards"; counts move to the chips. Open 5 starts with a top row (the Era-and-up cards at 150 px, at most 3, or else the best card), then a tally, "1 Gold · 2 Era · 4 Holo · 18 more", then the grid.

### P4. The NEW stamp is the loudest event, and it fires on almost every early card (opening, v7)
- **Evidence:** MOTION-SPEC §4: the stamp slams in (scale 2.8, thump, vibration) on every new card. With the plan's 0% duplicate bias, about 9 cards in 10 are new during the first 20 packs (C3: 1 to 13% copies). A new Standard gets the same slam as a new Gold.
- **Fix (pack):** tier the stamp.

  | Edition | When the card is new |
  |---|---|
  | Standard, Stage | A small New chip pops with a tick: no thump, no vibration |
  | Holo, Era | The stamp |
  | Gold, Full Art | The stamp plus the "first" line |

### P5. A rare copy shatters, while a rule says rare copies are kept (opening, v7)
- **Evidence:** MOTION-SPEC §4 shatters every copy. binder-view.tsx 311: "Gold and Full Art extras are never recycled"; plan §4 keeps one spare of Holo and up. A Gold breaking into 30 shards says rare cards are disposable.
- **Fix (pack):** shatter Standard and Stage copies, and Holo-and-up copies beyond the first spare. The first spare of Holo and up slides behind its twin: x2 badge, "Spare kept, worth 30 shards".

### P6. The card page undersells an owned rare card (card page)
- **Evidence:**
  - kpopcards.css 480: the card is 260 px wide on a light sheet; foils need a dark ground.
  - card-detail.tsx 134: the light sweep plays only when the card is new or not owned. An old Gold never shines when its page opens, a missing card does: the value signal is backwards.
  - Line 195 shows only the edition's share ("Gold · 1.2% of cards"): no spare value, no chance of this exact card, no "pulled 3 times".
- **Fix (integrator + cards):** a dark display case with the card at 320 px, the sweep on every open from Holo up, and a value block (wireframe 3).

### P7. Missing pockets carry no value (binder)
- **Evidence:** binder-view.tsx 101-107 and the third row of binder.png. A missing Era and a missing Standard are the same grey form, and only a gem of 20cqi tells them apart. Plan §4 moves missing cards to dimmed art plus "Missing".
- **Fix (cards):** the dimmed ghost keeps its edition's frame, rim and plate in full colour, and only the photo is dimmed. A missing Gold should look like an empty gold frame that you want to fill.

### P8. The golden pack borrows the Gold card's identity (lobby and pack)
- **Evidence:** lobby-view.tsx 203: the golden chip uses the Gold gem (`#bvc-g-UR`, the crown), the same as the "sure Gold" pity chip (251); the golden pack's face is gold (`GOLD_COLORS`, pack-opening.tsx 38). Its rule is "its fifth card is Holo or better" (pack-opening.tsx 221), a Holo about 94% of the time (C3). A gold pack that mostly yields a Holo teaches that gold means Holo.
- **Fix (pack + integrator):** the crown and the gold metal belong to the Gold edition only. The golden chip uses the Holo star, the pack face prints "Card 5: Holo or better", and the golden pack gets its own material (for example a pale champagne or white foil).

### P9. Your rarest cards have no stage (lobby and collection)
- **Evidence:** lobby-view.tsx 166 and 377: the 3 rarest cards are a mini fan of 58 px cards about five screens down. The pull history (413-418) is text only ("Gold", "Pack", "3 new"). The planned toploaders live only on the player page.
- **Fix (integrator):** a "Top of your binder" strip on the Collection header (the 3 toploaders, or the 3 rarest until the player chooses) and a "Rare pulls" log.

### P10. Group progress counts every card the same (binder header)
- **Evidence:** binder-view.tsx 349-351 shows "6 of 42 cards" and the kinds, with nothing per edition. A group's chase cards are named nowhere.
- **Fix (integrator):**
  - An edition strip: six gems, each with owned and issued counts, each one a filter.
  - A chase row with the group's Gold and Full Art cards.

### P11. The odds page has numbers but no faces (odds)
- **Evidence:** drop-rates.tsx 26-50: a table, and a bullet list for the chance of one card. The card page's tag doesn't link to it.
- **Fix (integrator + cards):**
  - One row per edition: a 62 px face, the rank ("4 of 6"), "1 in 22 cards", the spare value and the craft cost.
  - The card page's edition tag links to its row.

### Between sessions (not covered by the plan)
- **F1. The summary doesn't connect the pull to goals.** Add progress chips: "ITZY 4 of 31 (+2)", "Gold row 1 of 5 (+1)". Client data only.
- **F2. A rare pull leaves no trace in the lobby.** "Last pull" shows 5 equal cards (lobby-view.tsx 360-366). Hold the best card up with its edition line, and give each pull history row its best card's thumbnail (backend: `recent` needs the best card's number).
- **F3. After a Gold, the pity bar silently jumps back to 30.** One quiet summary line: "Gold guarantee reset: a Gold within 30 packs".

## 3. Proposals, ranked by impact over effort

| # | Proposal | Size | New data or backend | For |
|---|---|---|---|---|
| 1 | Small-size legibility and silhouette rules (4.1) | S | none | cards |
| 2 | Rarity line at the reveal from Holo up, coloured edition chip, smaller New | S | none (`computeOdds`) | pack |
| 3 | "Firsts" at the reveal and in the summary: first Gold, rarest so far, new best for a group | S | none (snapshot `owned` before `applyResult`) | pack, integrator |
| 4 | Tiered NEW stamp | S | none | pack |
| 5 | Best-card headline and progress chips in the summary | S | none | pack |
| 6 | Copies of Holo and up don't shatter (the first spare is kept) | S | none (matches plan §4) | pack |
| 7 | Golden pack separated from the Gold edition (gem, words, material) | S | none | pack, integrator |
| 8 | Missing ghosts keep their edition's frame | S | none | cards |
| 9 | **Toploader sleeve** for owned cards of Era and up in the binder: a static clear-sleeve edge and the pocket lifted by 2 px, at no per-frame cost | S | none | cards |
| 10 | Edition rank pips (1 to 6) next to the edition word on the reveal, the card page, the odds page and the filters; never on faces under 150 px | S | none | cards, pack |
| 11 | Edition strip and chase row on each group page | S-M | none (catalogue) | integrator |
| 12 | Odds page with faces and ranks | S | none | integrator, cards |
| 13 | Card page display case and value block | M | none: the rates, the per-card chance (`computeOdds`), `SHARDS`, the craft cost, the Moment and the copies all exist | integrator, cards |
| 14 | Open 5 summary: a best row and a tally | M | none | pack |
| 15 | "Top of your binder" strip and a "Rare pulls" log (Era and up, with date and pack number) | M | an endpoint listing the player's Era-and-up pulls (`firstAt` and `packNo` exist per card) | integrator |
| 16 | **Share image content** for the planned share (Gold and Full Art) | M | none | integrator |
| 17 | **Owner count**, "Owned by 3 players", on the card page and the share image | M | yes: a nightly count per card (no names, nothing personal) | integrator, backend |
| 18 | **Print number** per copy, "Print #12": the 12th pull of this card by anyone | M | yes: a sequence per card stored on each pull row, backfilled from pull times | integrator, backend |

- **Share image (16):** the card 1080 px wide, edition, rank, "1 in 83 cards", "Pulled 10 Dec 2026", "My 2nd Gold", the credit line, the link. Later: a finished edition row, a binder page (C2).
- **Owner count (17):** few owners is an honest brag; with about 100 players it will often say "Only you", which is fine.
- **Print number (18):** honest serial numbering. Cards never leave packs, so never "of 100".

Ship 1 to 10 with the v7 port and the card redesign, 11 to 15 with CARDS-COLLECTOR-1, 16 with the planned share, 17 and 18 only if the owner wants them.

## 4. Hard constraints

### 4.1 For the card designers

**Sizes at 390 px wide:**

| Where | Card width |
|---|---|
| Binder page | 95 px (kit) |
| Grid view | 108 px (3 columns) |
| v7 summary fan | 124 px |
| Open 5 grid | 62 px |
| Tray | 36 px |
| Ladder minis | about 95 px |
| Reveal | 287 to 320 px |
| Card page | 320 px (today 260); 360 px from 400 px-wide screens |

**Legibility minimums,** in CSS px, true at DPR 2 and 3:

| Card width | Must show | Name | Edition word | Gem | Other |
|---|---|---|---|---|---|
| 36 | frame, gem | none | none | 10 px, 1 px dark outline | The frame colour reads |
| 62 | photo, frame, gem, name | 9 px, 1 line | none | 12 px | |
| 95 to 108 | photo, name, gem, edition word | at least 11 px, 1 line | at least 9.5 px, capitals, tracking .06em or more | at least 14 px | Number may hide |
| 150 | the above, plus the group | at least 13 px | at least 10.5 px | 14 px | Group at least 9.5 px |
| 287 | every brief field | at least 24 px | at least 13 px | at least 18 px | Group, year and number at least 11 px; Full Art rate chip |
| 360 | the same | at least 30 px | at least 16 px | at least 22 px | At least 13 px |

**Contrast:**
- Text has at least 4.5:1 against the plate behind it at every size. Test on the lightest photo (Winter, light background).
- The gem has at least 3:1 against the plate.

**What the face shows, and where:**
- **Gem and edition word:** one place on all six editions, bottom left, right under the name, at the same relative position. That includes the borderless Full Art. In a binder row the gems then line up, and a player scans a page by its gems.
- **Rates on the face:** the Full Art rate chip stays where it is, after the edition word. Print no rate on the faces from Standard to Era: "60%" on a Standard tells a fan her bias card is junk. The rate lives on the reveal line, the card page and the share image. Gold may join only if the owner asks.
- **Nothing interactive on a binder face.** The face is one link. Counts, New, the star and the heart stay in the 30 px foot.

**Silhouette rule (P1):**
- Editions that share photo 1 (Standard, Stage, Holo, Gold) must be told apart at 95 px even with the photo blurred 2 px. Vary at least two of these:
  - the frame (for example: Standard none, Stage a 2 px colour band, Holo a foil border, Gold 4 px of metal);
  - the crop scale, in steps of 12% or more around the focal point;
  - the plate's shape.
- The test: render the four at 95 px, blur them, and ask someone to sort them.

**Ladder and edition colours:**
- **A real ladder:** visual weight rises with each edition. Nothing on Stage is brighter than on Holo, and at 105 px Era looks rarer than Holo (today it looks cheaper, as C2 noted).
- **Exclusive colours:**
  - gold metal appears only on Gold: not on packs, not on chips;
  - the rainbow rim appears only on Full Art;
  - the entity palette (`--a`, `--b`, `--c`) must never make a frame look gold or rainbow (see the v7 grid, where gold-palette Standards pass for Gold).

**Binder pockets:**
- **Glow:** at most 4 px outside the card (the gap between pockets is 8 px).
- **Budget:** 9 cards with no blend mode, no per-frame variable and no animation. Foils are static opacity gradients. The animated rim stays off under 150 px (kpopcards.css 1247).
- **Missing ghost:** the frame and plate in full colour, the photo dimmed (grayscale, brightness .75), and "Missing" in the plate. Age-locked subjects are unchanged.

**Tap targets:**
- The pocket is at least 95 x 147 px, and the foot controls have 44 px hit areas with at least 8 px between them.
- On the card page, keep tap to flip and drag over 8 px to tilt.
- Every new control sits outside the card and is at least 44 px.

### 4.2 For the opening designer

**Gestures and skip:**
- **Gesture count:** at most 7 for one pack (the tear, 5 cards, then Done or Open another) and at most 3 for Open 5. A tap always works wherever a swipe does.
- **Screen edges:** the iOS back swipe starts at the edge. Ignore swipes that start within 20 px of either side, and keep the pile at least 24 px from the edges.
- **Skip:**
  - "Reveal all" sits top right, is at least 44 px and is always visible. "Hold to speed up" (x3) sits bottom left.
  - Reveal all never hides a Gold or Full Art. It lands on the summary with that card held up, its rarity line and a moment of 1.5 s or less.
  - From Era up, one tap finishes the moment and never moves on (v7).

**Escalation:**
- The duration, light, sound and haptics rise strictly with the edition.
- From Stage up, each edition's "shown at" time is at least 15% longer than the one below. Standard and Stage are told apart by a cue (the beams), not by time.

**Time budget** for a player who opens 5 packs in a row. I used C3's expected cards per pack and the v7 "shown at" times, plus 250 ms for each swipe and 300 ms between cards.
- One average pack takes about 13 s: 1.5 s for the tear and the emerge, 7.9 s for the cards, about 2.5 s on the summary and 1.5 s for the next pack to arrive. Five packs take about 67 s and 35 gestures.
- **Today's baseline:** v6 needs 12 gestures per pack.
- **Treat 13 s as the ceiling.** Add no time to Standard, Stage or Holo; extra time belongs to Era and up only. About 1 pack in 4 holds an Era or better, and 1 in 14 a Gold or Full Art.
- **Targets:**

  | Moment | At most |
  |---|---|
  | One Standard card, from flip to next card | 1.2 s |
  | A pack with no Era or better, at a brisk pace | 10 s |
  | The same pack with Hold x3 | 4 s |
  | Summary buttons on screen, after the last card | 1.0 s |
  | Open 5 to its summary, with no Gold | 6 s |

**Reduced motion:**
- Keep v7 §8.
- Rarity must still read without motion: a static room tint per edition, the rarity line and the rank shown at once, and the still pause of up to 600 ms from Era up.
- No flash, no shake, no particles.

**Accessibility:**
- **Flashes:** at most one full-screen flash per moment, never more than 3 a second (WCAG 2.3.1), and no saturated red flash.
- **Screen readers:** at each hit, aria-live says "Gold, 5 of 6, Yeji, ITZY, new, your first Gold". The pile keeps its button role and label. Focus goes to the primary summary button (that already works).
- **Sound off is a full experience:** every audio cue has a visual twin.
- **Haptics:** Android only, so never the only signal.
- **Performance:** at most 260 particles alive, on one canvas. A blend mode is allowed only on one focused card, with a fallback (brief rule 6).

## 5. Wireframes (390 x 844, low fidelity)

### W1. Summary of one pack with a Gold (pack/opening)

```
+--------------------------------------------+
| [binder]        (+3 shards)        [sound] |
|                                            |
|          GOLD: Yeji, ITZY                  |  22 px, "GOLD" in gold
|     Your 2nd Gold . 1 in 83 cards          |  14 px
|                                            |
|                 .--------.                 |  best card held up x1.22
|       .--. .--. |  Yeji  | .--. .--.       |  the others in a 124 px fan
|       |  | |  | | (crwn) | |  | |  |       |
|       '--' '--' |  GOLD  | '--' '--'       |
|       New   x2  '--------'  New  New       |
|                                            |
| (crwn) Gold 5 of 6 . 3 new . 1 spare +1    |  chips
| [ ITZY 4 of 31 (+2) ] [ Gold row 1/5 (+1)] |  progress chips, tap = group
|                                            |
| [ Share this card ]                        |  Gold and Full Art only, 44 px
|                                            |
| [  Open another (3)  ]   [    Done    ]    |  54 px, primary on the left
|  Gold guarantee reset: a Gold within 30    |  12.5 px, quiet
+--------------------------------------------+
```

### W2. A group's binder page (integrator + cards)

```
+--------------------------------------------+
| Stray Kids                     12 of 42    |
| [#########-----------------------]  29%    |
| (o)5/8  <>4/8  +3/7  *1/6  W0/5  ++0/4     |  edition strip: gem 16 px,
|                                            |  each cell 44 px, tap = filter
| Chase  [FA ghost][FA ghost][Gold ghost] >  |  62 px, owned ones lit
|--------------------------------------------|
| Page 4                                     |
| +------+  +------+  #======#               |  owned Era and up: toploader
| |photo |  |photo |  #photo #               |  sleeve (double edge, +2 px)
| |FELIX |  |FELIX |  #HYUNJN#               |
| |(o)STD|  |<>STG |  #* ERA #               |
| +------+  +------+  #======#               |
|  x3  (s)      (s)    New (s)               |
| +------+  +------+  +------+               |
| |dim   |  |dim   |  |dim   |               |  missing ghosts: frame and
| |gold  |  |rainbw|  |silver|               |  plate in colour, photo dimmed
| |Missing  |Missing  |Missing               |
| +------+  +------+  +------+               |
|   (h)        (h)       (h)                 |  wish hearts, 44 px hit
+--------------------------------------------+
```

### W3. The card page as a display case (integrator + cards)

```
+--------------------------------------------+
| [x]                       [star]  [share]  |  dark case, 44 px controls
|                                            |
|      +------------------------------+      |
|      |                              |      |  card 320 px, sweep on every
|      |           (photo)            |      |  open from Holo up, tilt
|      |  YEJI                        |      |
|      |  (crwn) GOLD                 |      |
|      |  ITZY . 2019           0539  |      |
|      +------------------------------+      |
|      Tap to see the back . drag to tilt    |
|============================================|  the light sheet starts here
| Yeji  .  ITZY                              |  the value line shows above
| (crwn) Gold . 5 of 6 . 1 in 83 cards >     |  the fold; > = odds page row
| This exact card: about 1 in 2,000 packs    |  owned cards only
| You have 2 . a spare is worth 30 shards    |
| First pulled 3 Dec 2026, pack 41           |
| [Print #12]  [Owned by 3 players]          |  only with the new data (17, 18)
| All editions of Yeji                       |
| [C x2][U  ][R x1]                          |  ladder, 2 rows of 3
| [SR -][UR*][L -]                           |  missing rungs: ghosts (P7)
| The moment  |  Photo credit                |
+--------------------------------------------+
```

Evidence files I made: `ux/work/binder.html`, `binder.png`, `sizes.html`, `sizes.png`, and contact sheets `s1.png` to `s5.png`.
