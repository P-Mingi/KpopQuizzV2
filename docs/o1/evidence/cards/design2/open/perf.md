# Opening and binder performance at CPU x4 (2026-12-13)

Method: Playwright with the headless shell (chrome-headless-shell 1255), viewport 390x844, dpr 2, CDP `Emulation.setCPUThrottlingRate` 4, `next dev` (a development build, slower than production; the fixture that deals a chosen pack exists only there), real photos of the public catalogue, `?kcflags=v7,auto&kcpack=...`. Frame intervals are requestAnimationFrame deltas counted in the page. The headless shell has no GPU raster. Three rounds in a row for each edition, machine load 2.9 to 6.5.

Phases: A = tear and the four early cards (a tap every 1.4 s), B = the best card alone, with no tap (the Full Art, Gold, Era or Holo moment), C = leaving the card and the arrival of the summary.

| Pack | Phase | Mean fps, rounds 1 / 2 / 3 | p95 (worst round) | Longest frame, rounds 1 / 2 / 3 | Frames over 100 ms |
|---|---|---|---|---|---|
| Full Art | A | 49.4 / 51.0 / 54.5 | 33.4 ms | 317 / 117 / 100 ms | 2 / 3 / 0 |
| Full Art | B | 52.6 / 52.9 / 53.3 | 33.4 ms | 50 / 50 / 50 ms | 0 / 0 / 0 |
| Full Art | C | 53.5 / 54.1 / 56.4 | 16.8 ms | 183 / 167 / 133 ms | 1 / 1 / 1 |
| Gold | A | 51.6 / 53.7 / 54.7 | 33.4 ms | 117 / 117 / 83 ms | 2 / 2 / 0 |
| Gold | B | 58.3 / 59.2 / 59.3 | 16.8 ms | 67 / 50 / 50 ms | 0 / 0 / 0 |
| Gold | C | 53.9 / 56.3 / 57.0 | 16.8 ms | 183 / 150 / 150 ms | 1 / 1 / 1 |
| Era | A | 52.0 / 54.9 / 55.6 | 33.4 ms | 117 / 100 / 83 ms | 1 / 0 / 0 |
| Era | B | 58.9 / 59.5 / 59.5 | 16.8 ms | 50 / 33 / 50 ms | 0 / 0 / 0 |
| Era | C | 54.9 / 57.0 / 56.9 | 16.8 ms | 150 / 133 / 133 ms | 1 / 1 / 1 |
| Holo | A | 53.5 / 56.3 / 56.5 | 33.3 ms | 100 / 83 / 83 ms | 0 / 0 / 0 |
| Holo | B | 58.7 / 59.4 / 59.1 | 16.8 ms | 50 / 33 / 50 ms | 0 / 0 / 0 |
| Holo | C | 54.7 / 55.9 / 56.3 | 16.8 ms | 167 / 133 / 117 ms | 1 / 1 / 1 |

One more round after the last fixes (commit ccbc33f): best card 53.2 (Full Art), 59.3 (Gold), 59.5 (Era) and 59.3 fps (Holo), longest frame 50 ms, none over 100 ms; the summary drops one frame of 117 to 150 ms. Same figures as above.

Reading:
- The moment of the best card (B) holds 50 fps or more in 12 rounds out of 12, and its longest frame is 67 ms. The target of the brief is met.
- The first rounds of A pay for the first compile of the pages by `next dev`. The third round has no frame over 100 ms.
- C drops one frame of 117 to 183 ms each time, when React mounts the summary and five cards change size. It is after the reveal. Not fixed: building those cards ahead of time is the next step if a real phone shows it.
- Other screens, same method: binder 60 fps while scrolling, live card page 57 to 60 fps, no frame over 100 ms.
- Not measured: a production build and a real phone (the owner's phone test is step 1 of the report).

Evidence made with the drawn fixture, never with the photos of production: `*-sequence-390-before.jpg` and `*-sequence-390-after.jpg`, one image every 150 ms or so.
