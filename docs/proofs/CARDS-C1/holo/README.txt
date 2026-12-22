CARDS-C1b: Holo face frame, photo by photo (2026-12-22)

The pictures (outside git, real photos of people: docs/proofs/CARDS-C1/holo/ of the main checkout) show (one file per prototype card, before on the left, after on the right):
  The real card face (CardFront, the real card CSS, the real dot film of card-bake.ts) in headless Chrome, with the photo's focal point
  before (50/30 for most) and after (the face point). Cards: BV1-0021, 0045 (Giselle), 0189, 0348, 0486, 0617, 0770, 0942, 1086, 1254, and 1434
  (no face found by the tool: the point was read by eye; before, the face is cut off at the top).
faces-sheet-0..3.jpg: the 191 idol Holo photos, the face rectangle (green) and the point written (red). Made before the by-eye point of
  BV1-1434 (that card has no marks on the sheet).
holo-focal-results.csv: every photo: focal now, focal written, share of the film's dot area on the face before and after (real oceanDots).
Tools: apps/quiz/scripts/cards/holo-focal/ (faces.swift measures, build-focal.mts applies the rule, dot-cover.mts measures,
  proof-*.mts and proof-render.mjs draw). Rule: apps/quiz/src/lib/cards/holo-focal.ts. SQL (outside git): docs/chantier/sql/CARDS-C1b-holo-focal*.sql.
