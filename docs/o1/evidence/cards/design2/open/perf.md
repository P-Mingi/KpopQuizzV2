# Opening performance at CPU x4 (lane OPEN)

Method: Playwright with the headless shell (chrome-headless-shell 1255), viewport 390x844, dpr 2, CDP `Emulation.setCPUThrottlingRate` 4, `next dev` (development build, so slower than production), the dev fixture (`?kcflags=v7,auto&kcpack=...`). Frame intervals are requestAnimationFrame deltas counted in the page. The headless shell has no GPU raster, and the Mac was loaded (load average written next to each run). One run each, not repeated: the numbers below are what was measured.

Phases: A = tear and the four early cards (taps every 1.4 s), B = the best card alone, with no tap (the Gold, Full Art or Holo moment), C = leaving the card and the summary.

| Pack | Load avg (start -> end) | Phase | Frames | Mean fps | Median | p95 | Longest | Frames over 100 ms |
|---|---|---|---|---|---|---|---|---|
| Full Art | 7.5 -> 8.5 | A | 395 | 42.2 | 16.7 ms | 66.6 ms | 300.1 ms | 4 |
| Full Art | | B | 408 | 43.2 | 16.7 ms | 33.4 ms | 116.7 ms | 2 |
| Full Art | | C | 122 | 46.3 | 16.7 ms | 50.0 ms | 166.6 ms | 5 |
| Gold | 8.0 -> 7.0 | A | 415 | 43.3 | 16.7 ms | 50.0 ms | 433.3 ms | 6 |
| Gold | | B | 439 | 46.2 | 16.7 ms | 33.4 ms | 100.1 ms | 1 |
| Gold | | C | 128 | 48.6 | 16.7 ms | 33.4 ms | 166.6 ms | 3 |
| Holo | 6.7 -> 6.8 | A | 415 | 44.9 | 16.7 ms | 50.0 ms | 366.7 ms | 5 |
| Holo | | B | 496 | 52.1 | 16.7 ms | 33.4 ms | 100.0 ms | 0 |
| Holo | | C | 121 | 48.7 | 16.7 ms | 33.4 ms | 149.9 ms | 1 |

Reading: the median frame is 60 fps in every phase, but the mean is 42 to 52 fps because of a tail of long frames. Target (live card and Full Art opening 50 fps or more, no frame over 100 ms in a reveal) is NOT met for Full Art (43 fps, 2 frames over 100 ms, longest 116.7 ms) nor Gold (46 fps, 1 frame at 100.1 ms) in phase B. Holo phase B meets it (52 fps, longest exactly 100.0 ms). The longest frames of phase A (300 to 433 ms) are the first tear and the first pile build (pack mounted by React, cardsReady, the card faces painted for the first time), in a development build. Not diagnosed further; no production build was made (ORCH runs `next build`). The binder was not measured (not the opening).
