# What actually ships on `Rynki`

This is the public Git application, not either differently sourced Sites deployment. A dependency pinned to solid-virtual-scroll commit `cb84474ba1fac70437f993d9f92f721e4721d80f` supplies the **same fixed-pitch window calculation** as the previous in-app function. Data, threshold 64, overscan 7, scroll owner, focus handling and Solid row template remain unchanged. The host still assumes uniform row pitch; the [separate variable-height experiment](https://github.com/adsqx/trading-lab-demo/pull/17) is not enabled. The library's general variable-height JSX component remains a separate API.

## Reproduction

Run `npm ci --ignore-scripts && npm run build` in isolated copies of both the base `341200aa013f6af580d16d0a2af1251ce33a08c7` and this revision (Node 24; Vite 7.3.8). `diff -qr path/to/base/dist path/to/candidate/dist` must produce **no output**. The production files are equal, not just the rendered market range. In each `dist/`, use `sha256sum -c /absolute/path/to/bench/market-geometry/build.sha256` to compare against the [reference manifest](build.sha256). The library tests additionally compare the generated 64/7 helper to its configurable factory and check 371,280 range-input combinations. This is a source/integration improvement; it makes no claim that identical browser code is faster.

## Timing experiment, before final specialization

[Summary](factory-summary.md) and [per-visit measurements](factory-samples.csv) (36 numeric CSV records, no traces, account information or machine paths) compare a prior configurable-factory import, **not the byte-identical release**. Chromium desktop and emulated mobile; no physical phone was available. One post-timing baseline keyboard assertion failed; all 18 candidate visits passed. Do not rank equivalent production code by noisy timing results.
