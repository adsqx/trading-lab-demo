# Public Markets: paired native scrolling on /rynki

This experiment compares the incumbent fixed-pitch Solid window at 341200aa with measured pitches from the public Solid Virtual Scroll library's headless subpath. There is still just one native scroll owner: the document on desktop, the existing workspace on mobile. Text, price feeds and paper-trading handlers are not modified by the production component. There is no exchange traffic in the benchmark.

The test builds and serves both actual frontends in isolation. Shared test-only inputs: 120 or 574 equal-height rows, or 1000 rows of which every fifth is 118px tall; 40 scroll frames with 8 deterministic quote updates. HTML/CSS/row content otherwise identical. Headless Chromium Linux and an emulated 390×844 mobile viewport; **not physical Android or iOS**. Timing covers startup, seek/scroll with updates, main task/script/style/layout, renderer process CPU, heap. Separate correctness playback covers far-end reach, clipped/overlapping rows, Home/End/Page/arrow keys, details and Back focus, search and zero writes. Failure records are retained, not counted as successes. Three matched blocks per dataset/device alternate arm order: this is a targeted comparison, not a significance claim.

## Reproduction

In a sibling working tree named app-base, check out 341200aa013f6af580d16d0a2af1251ce33a08c7 and install its locked dependencies. Set PUBLIC_BENCH_BASE instead for another path. Install the candidate with npm ci. Supply an installed Chromium using CHROMIUM_PATH or Playwright. Run one suite at a time:

    ARMS=incumbent,keyed  OUT=keyed  REPEATS=3 node tests/perf/directory-stages.mjs
    ARMS=incumbent,ordered OUT=ordered REPEATS=3 node tests/perf/directory-stages.mjs

The keyed candidate uses the existing per-index Solid DOM path, the same native scrollbar and a ResizeObserver-backed shared geometry index. The ordered candidate additionally recycles DOM slots left-to-right for deep jumps. The discarded reverse-pool trial redistributed slots in the opposite order; its recorder used equivalent explicit selectors for tall rows. Compare a candidate only with its matching control within the same raw report. These are **public-repo source** benchmarks, not tests of the live private server. Do not copy private accounts, feed configuration, hosting secrets, or production endpoints into this fixture.

## Initial results

With 1000 varying rows the old geometry clipped alternating tall rows by up to 48px desktop/54px mobile, versus 0px in the measured candidates. At 120 uniform rows the reverse-pool trial held 20 rows vs 27, but phone median p95 was 50 vs 33ms and task time 1071 vs 563ms. Reducing mounted rows did not justify substituting that arm. Its traces showed higher style recalculation (298 vs 171ms). Ordered reuse avoids reversing the DOM on a full-window jump. At 1000 varying rows it reduced phone main-thread task time (1062 vs 1473ms), but at 574 uniform rows on desktop p95 worsened (200 vs 150ms). Neither pool justifies an unconditional rollout. An incumbent Home/Down focus timeout during its second mobile dynamic-row block is preserved in the raw ordered report.
