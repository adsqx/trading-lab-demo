# Experimental measured Markets window

Regular visits to `/rynki` still use the original fixed-pitch window. A direct desktop visit to `/rynki?market-scroll=measured` opts in to a separate controller; it measures rows only above 240 matches. A phone and the bundled 120-instrument catalog retain fixed geometry. This experiment does not enable a new data feed or change the simulated catalog, price source, account or transaction behavior.

The window uses the unchanged numeric `HeightIndex` from [Solid Virtual Scroll](https://github.com/adsqx/solid-virtual-scroll/blob/e8bac10112c9a582ba61adafb47585b5b081ed63/src/engine.ts). DOM border-box measurements correct estimates, retain the first visible anchor and update offsets without nesting another scroll container. Navigation mounts the target range before moving focus. Fixed pitch remains the default because it can be faster when rows have the same height.

## Local comparison

Create a separate checkout at the public reference `341200aa013f6af580d16d0a2af1251ce33a08c7` and run `npm ci` in both checkouts. From the experiment checkout:

```sh
npx playwright install chromium
PUBLIC_BENCH_BASE=/path/to/reference node tests/perf/directory-measured.mjs
```

The harness injects extra instruments derived from the same deterministic simulator at build time. Its variable-height fixture enlarges every fifth row. It records frame intervals, Chromium main-task durations, renderer CPU, mounted rows and overspill. It checks natural scroll ownership, Home/End/Page/arrow navigation, search and restoration after Back. No fixture or external order request reaches the application build. `FOCUS_STRESS=1` repeats synchronous Home and ArrowDown at the tail eight times. `NO_OPTIN=1` checks that the candidate keeps the fixed-pitch path. Results are saved under `dist/markets-measured-bench/`.

An earlier automatic-activation prototype mounted at most 20 rather than 27 rows in the audited positions; its tall content fit rather than extending 48 px beyond its row. That prototype did not yield a faster frame interval: in two 574-row pairs the median p95 was about 200 vs 158 ms with tall rows and 217 vs 175 ms with uniform rows. These headless runs are not end-user FPS and are not measurements of the final focus correction or the optional Spot feed. There is no setting change on ordinary visits, and the experiment is not a production performance recommendation.
