# Trading Lab

A browser-only market dashboard built with Solid, TypeScript and Canvas. The UI is in Polish. This portfolio edition generates **synthetic data** for a fixed session ending 8 January 2025, 12:00 UTC. No exchange connection, model, login, account or order execution is included. The figures are illustrative and unsuitable for trading or backtesting.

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
- **Rynki**: press Ctrl/⌘ K and search for `ETH/USDC`. Open a pair and switch timeframes. Arrow keys move the cursor, +/− zoom, and **Linia** starts a two-point annotation.
- **Analityka**: compare changes and ranges; switch between one, three and seven days. The scanner's ranking always covers the last simulated 24 hours.
- **Czat**: try “Co to jest spread?”. A local glossary streams its answer in short chunks through Chat Maker. It is not AI. Leaving the view clears the conversation. User input is rendered as text, not Markdown.

## Implementation

- [Solid Signal Store](https://github.com/adsqx/solid-signal-store) tracks route, layout, search terms, pagination, chart state and chat input. Selectors stay scoped to the current catalog or analytics snapshot.
- [JSNQ](https://github.com/adsqx/jsnq) selects rows from a normalized catalog index, matches symbols and filters scanner, pulse and chart data. [Market queries](ui/market-queries.ts) cap traversal at one level and skip result paths. Ranking uses stable native comparators; the pulse maintains three leaders per category in one pass.
- [Solid Chat Maker](https://github.com/adsqx/solid-chat-maker) and [Chat Maker Core](https://github.com/adsqx/chat-maker-core) load when the chat opens. [DemoChat](ui/DemoChat.tsx) uses the controller for incremental message updates and MessageField for formatting predefined answers.
- [The simulator](ui/simulator.ts) drives the scanner, ticker, depth and sparklines. A dedicated [chart worker](ui/candle-worker.ts) samples the same deterministic price curve and renders candles away from the main thread. Each interval samples the curve independently; OHLC extrema are estimates, not aggregated trades.

Layout preferences are saved in browser storage. The production build loads its fonts and code from the same origin. All interactions after loading run locally.
