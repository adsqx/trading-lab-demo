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

## Incumbent keyed DOM reconciler with shared dynamic geometry

All entries below are medians of the matched **per-visit** values in that arm; 40 frame intervals and eight price-update batches per visit. Main task time is ms over the trace, not all-core CPU. PSS is the sum of renderer PSS from a separate sample after the trace. Touch is emulated. All raw observations including per-frame data are in [keyed.json.gz](keyed.json.gz).

|Dataset|arm|samples|p95 frame (ms)|main tasks (ms)|process CPU (ms)|PSS (MiB)|peak rows|clipped (px)|
|---|---|---:|---:|---:|---:|---:|---:|---:|
|1000:d:variable|incumbent|3|466.5|3553|12990|214|27|48|
|1000:d:variable|keyed|3|166.6|1916|8230|213|20|0|
|1000:m:variable|incumbent|3|66.6|1312|2030|179|27|54.0|
|1000:m:variable|keyed|3|66.7|1134|2190|173|20|0|
|120:d:uniform|incumbent|3|366.7|1324|8260|182|27|0|
|120:d:uniform|keyed|3|166.7|1342|8580|179|20|0|
|120:m:uniform|incumbent|3|33.4|720|1160|138|27|0|
|120:m:uniform|keyed|3|33.3|535|940|138|20|0|
|574:d:uniform|incumbent|3|266.7|2851|10510|205|27|0|
|574:d:uniform|keyed|3|250.0|2371|12130|200|20|0|
|574:m:uniform|incumbent|3|49.9|1221|2030|175|27|0|
|574:m:uniform|keyed|3|33.4|1253|2250|166|20|0|

The shared keyed geometry, not slot reuse, is the leading measured candidate. On the built-in 120-instrument workload it improved all three desktop frame-tail pairs while renderer CPU rose about 4%; phone CPU fell. At 574 uniform instruments renderer CPU still rose ~15% on desktop and ~11% on phone despite better frame tails and smaller renderer PSS. Do not describe this as an unconditional performance improvement or deploy without an explicit decision on that trade-off. No physical device or GPU-time equivalence is claimed.

## Optional hybrid and keyboard handoff

The separate opt-in `?market-scroll=auto` retains the incumbent arithmetic/buffer for >240 uniform rows. The very first observed pitch difference switches to the library's measured window; removing that difference switches back. A targeted isolated replay changed the height of a row above the viewport and restored it: after allowing the normal compact-header animation to finish, the same visible anchor node retained its exact screen Y in both profiles. Measurement did not require synchronous row rectangle reads. Over an instrumented 40-frame path the hybrid received 825/824 RO entries, in 39 batches, taking ~11.0ms desktop/~2.4ms emulated mobile inclusively. Those are callback costs, not total presentation time, and are not comparable to the independent uninstrumented trial as wall-time percentages.

Three-block hybrid trial at 574 uniform desktop: 27 mounted in both, control/hybrid median p95 316.6/150.0ms, main tasks 1771/1803ms, renderer CPU 8430/7970ms. At 1,000 varying desktop: 249.9/233.4ms, 2400/2081ms and 11330/9470ms. The first hybrid report retained 3 post-timing mobile keyboard failures (one in the candidate and two in the control); its mobile aggregates cannot establish a full set of matched observations. Keep the report, including errors, rather than counting missing rows as wins. All 8 separate candidate visits with repeated rapid Home/Down passed after moving focus *after* window positioning and checking it for a bounded number of frames. This corrective check is not a new incumbent speed comparison. Physical Android/iOS has not been measured. Do not equate this GitHub application with the separately hosted read-only Futures demo.
   
[First hybrid paired study](hybrid-first.json.gz) · [keyboard recheck](keyboard-recheck.json.gz) · [observer and transition diagnostics](hybrid-observers.json)

    ARMS=incumbent,auto OUT=auto CASES=574:d:uniform,574:m:uniform,1000:d:variable,1000:m:variable REPEATS=3 node tests/perf/directory-stages.mjs
    ARMS=auto OUT=keyboard-check FOCUS_STRESS=1 CASES=574:m:uniform,1000:m:variable,574:d:uniform,120:m:uniform REPEATS=2 node tests/perf/directory-stages.mjs
    node tests/perf/auto-check.mjs
