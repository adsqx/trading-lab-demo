# Trading Lab

A Solid, TypeScript and Canvas market dashboard with a Polish UI. It starts with **synthetic data** from a reference session ending 8 January 2025, 12:00 UTC. The default simulation makes no exchange requests. Selected instruments offer opt-in, read-only Binance Spot data and an optional Bun/SQLite simulator. No exchange account, API key, or exchange order execution is included.

## Try it locally

Use Node.js 24, npm 11 and Bun 1.4 (test runner). `npm ci` installs the exact published versions of Chat Maker and its shared Core from the npm registry. The demo pins both to `0.0.0-stream.13` rather than using a floating preview tag. No environment file or API key is needed.

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run preview
```

Open the local address printed by Vite. For development, run `npm run dev`. The interactive chart uses a Worker when OffscreenCanvas is available and falls back to Canvas 2D on the main thread if needed. To serve the output from a static host, serve `dist/` at the origin root and rewrite page routes to `index.html`.

For desktop and mobile browser regression tests, run `npx playwright install chromium` and `npm run test:e2e` after building.

## Explore

- **Panel**: cycle through gainers, losers and volume in the market pulse.
- **Rynki**: sort the entire catalogue by price change, turnover or name. With an instrument focused, use ↑/↓, Page Up/Down, Home or End. Return from its detail view to recover the scroll position and keyboard focus. Press Ctrl/⌘ K and search for `ETH/USDC`. Open a pair and switch timeframes. Arrow keys move the cursor, +/− zoom, and **Linia** starts a two-point annotation.
- **Analityka**: watch an isolated replay, not an exchange feed. Each visible second advances 15 simulated minutes. Pause, step or restart; changing the chart window (1/3/7 days) does not rewind the clock. The scanner, high/low, turnover and market breadth follow the rolling 24-hour window. Focusing a scanner result pauses playback. The rest of the demo stays at the reference time; leaving Analytics suspends playback; returning resumes the same replay.
- **Czat**: try “Co to jest spread?”. A local glossary streams its answer in short chunks through Chat Maker. It is not AI. The conversation stays in this browser tab across in-app navigation, until reload or **Wyczyść**. User input is rendered as text, not Markdown.

## Implementation

- [AppShell](ui/AppShell.tsx) owns a single persistent frame, heading, left rail, central content and reusable contextual rail. Routes supply headings and widgets rather than their own layouts. Desktop uses the browser scrollbar, with native sticky rails that never move when the center scrolls. Phones retain the workspace scrollport; phone and tablet place the same contextual widgets below the main content. The compact left rail and phone instrument sheet preserve the shell rather than mounting a second workspace.

- [Solid Signal Store](https://github.com/adsqx/solid-signal-store) tracks route, layout, search terms, sort and render window, chart state and chat input. Selectors stay scoped to the current catalog or analytics snapshot.
- [JSNQ](https://github.com/adsqx/jsnq) selects rows from a normalized catalog index, matches symbols and filters scanner, pulse and chart data. [Market queries](ui/market-queries.ts) cap traversal at one level and skip result paths. Ranking uses stable native comparators; the pulse maintains three leaders per category in one pass.
- [Solid Chat Maker](https://github.com/adsqx/solid-chat-maker) and [Chat Maker Core](https://github.com/adsqx/chat-maker-core) load when the chat opens. [DemoChat](ui/DemoChat.tsx) uses the controller for incremental message updates and MessageField for formatting predefined answers.
- [The simulator](ui/simulator.ts) drives the scanner, ticker, depth and sparklines. A dedicated [chart worker](ui/candle-worker.ts) samples the same deterministic price curve and renders candles away from the main thread. Each interval samples the curve independently; OHLC extrema are estimates, not aggregated trades.

Layout preferences are saved in browser storage. The production build loads its fonts and code from the same origin.

## Public Spot feed

Use **Binance Spot** on the home or instrument panel to switch its quote, candle chart and five book levels to exchange data for BTC/USDT, ETH/USDT and SOL/USDT. The market directory, rankings and analytics remain synthetic. Spot disables 30s bars (only 1s, 1m, 5m and 15m), and never replaces an unavailable Spot quote with a simulated quote. Reload returns to simulation.

The transport uses the [official public market-data hosts](https://developers.binance.com/en/docs/products/spot/rest-api): Binance Spot WebSocket for ticker/candles and periodic REST snapshots for the order book, candle history and fallbacks. **Odczyt okresowy · REST** means a recent REST quote, not an active stream. The connection retries with capped exponential backoff; candle revisions reconcile with at most 120 real history rows without manufacturing missing bars. No hidden feed runs outside the two instrument views or in simulation.

For a static host or the existing Sites asset worker, use [the shipped portfolio CSP](hosting/content-security-policy.ts) as the HTTP `Content-Security-Policy` header. The only extra `connect-src` hosts are `https://data-api.binance.vision` and `wss://stream.binance.vision`. Replace old Futures Demo host exceptions on a public deploy (keep the separate private terminal unchanged). Vite Preview tests already use the public policy. Spot is optional if a browser, host, or provider blocks the connection: show the fallback status, not a bypass.

## Paper simulator

Run `npm run build` then `npm run paper` for the optional Bun host at `http://127.0.0.1:3000`. The two sides of the ticket, **Kup** and **Sprzedaj**, open one simulator flow linked from each supported instrument and available under **Zlecenia**. Preview does not submit. Confirmed fills use a fresh server-side public Binance Spot quote or fail without changing the portfolio. No order is sent to Binance. The local ledger offers 10,000 virtual USDT per browser session, keeps its records in SQLite, and synchronizes revisions through SSE across tabs. A lost acknowledgement can be retried with the same idempotency key even after reload.

The static build stays usable for market data and shows that the paper server is unavailable instead of pretending orders are recorded. The [Bun server notes](server/paper/README.md) cover persistence, configuration and limitations. Tests: `npm run test:paper` for the API, transactions and persistence, and `npm run test:paper:e2e` for an opt-in real Chromium + Bun/SQLite run using only loopback and known test prices.

## Diagnostics and chart recovery

**Diagnostyka** measures frame cadence, actual Canvas draw time, source status, event rate, reconnects, age and approximate provider-to-browser delay when a provider timestamp is known. It is local and does not sample when closed. The [chart recovery notes](docs/chart-resilience.md) describe backpressure and Worker restart with a bounded Canvas fallback.

## Directory performance

The demo contains 120 synthetic instruments, not a network-backed paginated endpoint. Above 64 matches the [render window](ui/workspace/market-window.ts) tracks the browser document on desktop and the workspace scrollport on phones, with seven spare rows on each side, and retains the focused link. Results at or below 64 keep every link mounted (including the 60 instruments in one quote currency). Filtering and ordering always cover the full dataset.

With Chromium installed, run `node tests/perf/directory.mjs` to measure the current catalog and synthetic 574/2,000/10,000-row fixtures. Run it with `--crossover` to compare full and windowed rendering at equal sizes. Both commands build an isolated local preview; fixtures reuse existing quotes and traces and are never included in the shipped app. They measure directory work, not generation of a 10,000-symbol market feed. The harness also validates the final row and a search for that row. Frame timings are hardware-dependent; do not infer a frame-rate improvement from a reduction in DOM size.

### Market-list geometry

The public Git demo keeps its existing document scroll on desktop, workspace scroll on phones, and fixed CSS row pitch. It imports `rowWindow` from the pinned Solid Virtual Scroll `fixed-pitch-range/default` subpath. That module is generated from `createFixedPitchRange(64, 7)` so no second copy of the range algorithm is maintained; the compiled client is byte-for-byte identical to the baseline. This is a shared geometry integration, not a measured runtime speedup. The Solid row template, below-threshold full list, focus pin and overscan remain the host's. This integration does **not** make this app's rows variable-height or claim that either hosted Site uses this entry point. The separate [variable-height experiment](https://github.com/adsqx/trading-lab-demo/pull/17) records both gains and regressions.

To replay the matched application tests, provide a separate checkout of baseline `341200aa013f6af580d16d0a2af1251ce33a08c7` with its dependencies in `PUBLIC_BENCH_BASE`, and optionally set `CHROMIUM_PATH` to an installed Chromium. Run `ARMS=incumbent,shared OUT=uniform REPEATS=3 node tests/perf/uniform-parity.mjs` from this checkout. Only this test build expands the demonstration catalog or drives repeatable quotes.

The [release parity report](bench/market-geometry/README.md) includes the complete production-file checksums and the original matched timings.
