# KpopCards DESIGN-2: brief for every agent (read this first)

Workspace: `/tmp/claude-0/s/312728239571/scratchpad/cards2/` (called `W/` below). Date: 10 Dec 2026.

## The product

KpopCards is a free K-pop photocard game at bunnyverse.org/kpopcards. Players open packs of 5 cards. A free stock refills
one pack every 10 minutes, up to 5 waiting. Every 10th pack is a Golden pack. Duplicates turn into shards, and shards
buy packs or craft a chosen card. A binder holds the collection, page by page per group. Panoramas are group photos split
across 2 or 3 cards. Card kinds: idol (75 %), group (15 %), event (10 %).

Six rarities. Players only ever read the edition name and see a gem shape:

| Code | Player name (edition) | Odds per card | Shards for a copy |
|---|---|---|---|
| C | Standard | 60 % | 1 |
| U | Stage | 24 % | 2 |
| R | Holo | 10 % | 5 |
| SR | Era | 4.5 % | 12 |
| UR | Gold | 1.2 % | 30 |
| L | Full Art | 0.3 % (shown on the card) | 80 |

The 5th card of a pack is at least Stage. After 29 packs without a Gold or a Full Art, the 30th pack's 5th card is Gold.

Data on a card face: number (`BV1-1080`), idol name, group name, debut year, rarity, edition, one portrait photo
(webp, 640 x 989, focal point in the file name: `felix-stray-kids-s5-50-30` means x 50 %, y 30 %). The Full Art also
shows its rate (`0.3%`). The photo credit (photographer, licence) lives on the card's own page, not on the face.

Audience: K-pop fans, many of them teens, mostly on phones (390 x 844 is the reference). The pack opening happens in a dark room.

## The owner's verdict (Mingi, 10 Dec)

- UX: "not bad", still analyse it and propose changes.
- UI: not beautiful enough, above all the Holo. The booster (pack) "smells AI slop from 10 km": redesign it.
- Goal: a result **twice as impressive**, that makes people truly want to collect the cards for their **value and rarity**.
- Inspiration for animation and rare designs: **Pokemon TCG Pocket** (opening a rare card, the rare card designs, the animations).

## What exists today (the baseline)

- `W/context/baseline-current-cards.png`: today's 6 editions with real photos, tilted, plus the card back and the pack.
  Look at it first: the Holo barely shows, the six editions look alike apart from the frame colour, the pack is a generic gradient.
- `W/context/kit-demo-current-ui.png`: today's lobby, binder, opening summary and pack (a faithful recreation).
- `W/context/code/`: the real product code (React + one CSS file). `card-art.tsx` is the card markup, `kpopcards.css` the styles
  (editions at lines ~255-300 and ~600-640), `kc-tilt.ts` the pointer tilt, `pack-opening.tsx` + `reveal-steps.ts` the opening,
  `fx.ts` the particles, `rules.ts` the rules. Cards scale with container query units (`cqi`).
- `W/context/kit/`: a framework-free recreation of today's UI (`kit.js`, `kit.css`, local fonts, mascot). `NOTES.md` explains it.
  `kit/baseline.html` shows how to build today's cards with the real photos.
- `W/context/prior/`: earlier work. `KPOPCARDS-UPGRADE-PLAN.md` (what 5 critics found), `MOTION-SPEC.md` (the v7 opening spec:
  real 3D pack, swipe tear, light flood, per-edition reveal moments, NEW stamp, copy shatter, summary), `pack-opening-v7.html`
  (the v7 prototype, one file), `v7-shots/`, and the critics' reports C1 to C4 and O1.
- `W/context/photos.json` + `W/context/assets/cards/`: the **only 6 photos** you may use, one per rarity, all adults, all
  Wikimedia Commons CC BY with the credit in the JSON (keep a credits line in any page you make):
  Winter (aespa) Standard, Miyeon ((G)I-DLE) Stage, Felix (Stray Kids) Holo, Hyunjin (Stray Kids) Era, Yeji (ITZY) Gold,
  Bang Chan (Stray Kids) Full Art. You may show any photo in any edition in your prototypes.

Fonts available locally: `W/context/kit/fonts/` (DM Sans, Archivo variable width, Martian Mono). You may propose other fonts
(Google Fonts or self-hosted open licences), named in your report with their licence.

## Tools

- Screenshots: `node W/tools/shoot.mjs --root <folder> --page <path in root> --out <png> --w 390 --h 844 [--dpr 2] [--wait 800]
  [--eval "js"] [--cpu 4 --fps 3000]` serves the folder and shoots one page with the preinstalled Chromium (Playwright is
  preinstalled: `require('playwright')`, never run `playwright install`). `--cpu 4 --fps 3000` prints the frame rate under a
  4x CPU throttle: use it for the performance check. Write your own Playwright script when you need several frames or interactions.
- Look at your own screenshots with the Read tool, critically, before you call anything done.
- Design skills you should read before designing: `/root/.claude/skills/synced/6d779fcb-69d8-4748-81af-4d0984b51f58_df26cfe3-08b8-4631-a568-564e89ecab48/frontend-design/SKILL.md`
  and the `ui-ux-pro-max/SKILL.md` next to it.

## Hard rules (all agents)

1. **Original work only.** Learn from Pokemon TCG Pocket and other games, never copy their trade dress, symbols, layouts 1:1,
   names, logos or artwork (no energy symbols, no HP, no Poke Ball, no "EX", no crown rarity icon copied as is). Techniques
   (holofoil, texture, full art, gold foil, sparkle, 3D tilt) are generic and fine.
2. **No GPL code.** `simeydotme/pokemon-cards-css` (poke-holo) is GPL-3.0: you may study what it does and describe it, never
   paste or port its code or its texture images. Write every line yourself.
3. **No group logos** and no trademarked emblems drawn or traced. Group names as plain text only. No KPop Demon Hunters art.
4. **Photos:** only the 6 above. No other image downloads. Generate textures yourself (CSS gradients, SVG filters, canvas noise
   turned into data URIs). Never use `curl`, `wget` or Python to fetch web pages; research uses WebSearch and WebFetch only.
5. **Player-facing text in English**, with no em dash, no en dash, no ellipsis character or "...", no emoji.
6. **Performance (mobile first):** animate `transform` and `opacity`; CSS variables only when they feed a transform or opacity.
   Target 60 fps on a mid phone (check with `--cpu 4`). The binder shows up to 9 cards at ~105 to 150 px wide: grid cards must stay
   cheap (no per-frame work, no blend-mode stacks on 9 cards). The v7 rule "no blend modes on a card or a pack during the opening"
   exists because of low-end Android: you may propose a measured exception for ONE focused card (reveal close-up, card page),
   with a cheap fallback, and say so in your report. Particles: one canvas, at most 260 alive.
7. **Reduced motion:** every effect has a still version (`prefers-reduced-motion`, and the `.rm` class of the app).
8. **Legibility:** the name, the edition and the gem must read at 105 px wide (binder), 287 px (reveal) and 360 px (card page).
9. **Keep the data model.** Designs must work with the fields above. Anything that needs new data (serial numbers, print runs,
   owner counts, new rarities) is welcome as a **proposal**, clearly marked, with what it would need.

## Folders

`W/research/` (research agents), `W/ux/` (UX agent), `W/design/cards/` and `W/design/pack/` (design agents), `W/review/` (critic).
Write only in your own folder. Reports in Markdown, English, plain and concrete: numbers, timings, colours, px, and why.
