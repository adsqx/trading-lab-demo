# Public app follow-up: release gate
Reference public Git baseline: `341200aa013f6af580d16d0a2af1251ce33a08c7`. These measurements exercise the app served by this repository (120 simulated instruments by default), **not the differently sourced public or private hosted Sites**. No private source, real accounts, secrets or production configuration are included. Secondary sizes use isolated synthetic fixtures for controlled comparison, not production data.

The [hybrid confirmation](hybrid-confirm.json.gz) has 36 complete paired-run observations with zero functional failures, but the current 120-row desktop case was slower. A [lean patch](lean-tested.patch), relative to experimental PR head `1d9d6cb1f47bac99b2190fc0ecef36377297e916`, keeps the host's fixed-pitch window when rows are uniformly sized, uses the shared headless height corrections otherwise, measures the natural child, and avoids the alternate DOM pool. The shared geometry subpath in the new dependency pin is byte-identical to the timed code. Neither trial is evidence to switch the current default.

For the lean candidate, [all 36 observations](lean-confirm.json.gz) completed, including Back/keyboard/filter on desktop Chromium and an emulated 390×844 mobile viewport. Every dynamic case eliminated clipping; there is still a frame/CPU cost on the real 120-row default. Median per-visit observations on the same fixtures, 40 sampled intervals and eight equal quote updates:
    
```text
complete True browser 158.0.8127.0 36 observations; 0 failures
case | arm | N | p95 ms | main ms | renderer ms | renderer MiB | mounted | clip px
1000:d:variable | incumbent | 3 | 216.6 | 2278.8 | 9950.0 | 217.9 | 27 | 48
1000:d:variable | auto | 3 | 283.3 | 2321.9 | 9070 | 208.1 | 20 | 0
1000:m:variable | incumbent | 3 | 133.4 | 2183.9 | 3300 | 171.8 | 27 | 54.0
1000:m:variable | auto | 3 | 50.1 | 1074.8 | 1870 | 175.0 | 20 | 0
120:d:uniform | incumbent | 3 | 183.2 | 1366.4 | 7290 | 183.1 | 27 | 0
120:d:uniform | auto | 3 | 233.3 | 1614.2 | 9410 | 182.9 | 27 | 0
120:m:uniform | incumbent | 3 | 33.4 | 674.4 | 1220.0 | 138.4 | 27 | 0
120:m:uniform | auto | 3 | 66.7 | 992.0 | 1470.0 | 140.1 | 27 | 0
574:d:uniform | incumbent | 3 | 300.1 | 3659.6 | 12410 | 209.5 | 27 | 0
574:d:uniform | auto | 3 | 250 | 2812.3 | 9900 | 205.8 | 27 | 0
574:m:uniform | incumbent | 3 | 83.3 | 1343.8 | 2050 | 178.3 | 27 | 0
574:m:uniform | auto | 3 | 66.7 | 1705.2 | 2650.0 | 167.7 | 27 | 0
```

Alternating test order and outer counters do not eliminate host noise; do not treat three samples as proof of a universal speed difference. A candidate only qualifies if it also preserves the real 120-row experience. On a clean checkout use the benchmark script per README with `ARMS=incumbent,auto OUT=lean REPEATS=3` after applying the lean patch. The `market-scroll=auto` query string only selects the benchmark's target; the lean candidate has no URL-selected renderer in the production code. Integrated benchmark checks use simulated quotes only, disable outbound writes, and do not place orders.

Latest: [natural-height correction, full paired results, and release decision](natural-size.md).
