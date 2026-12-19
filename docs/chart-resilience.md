# Chart recovery and rendering budget

The instrument page uses a dedicated Canvas Worker and retains the most recent completed chart checkpoint on the host. A Worker that errors or does not reply in the foreground gets one retry on a new canvas. If the retry fails, another canvas uses the same rendering runtime on the main thread. The viewport, committed annotations, keyboard focus, and last provided market snapshot survive this handoff. Uncommitted gestures are not replayed. A background tab does not count as a Worker timeout.

The renderer accepts up to 120 candles and holds up to 20 annotations. One batch of at most 24 chart inputs can await a painted frame, while at most 24 more wait on the host. Superseded pointer moves and adjacent data snapshots can coalesce. Under extreme saturation the queue sheds input instead of growing without a limit. The canvas backing store is bounded to 4096 pixels per side and 8,388,608 pixels in total. These are chart-specific bounds, not measurements of browser-process memory.

Chart diagnostics distinguish renderer status, recovery attempts, and overflow from feed events. When enabled, draw timing samples at most one actual draw per second and reports CPU-side elapsed time spent issuing Canvas drawing commands. It does not measure GPU or compositor time.

Run `npm run build` then `npm run test:e2e -- --grep 'Worker|chart draws'` to exercise startup timeout, real Worker exceptions, the fallback renderer and cleanup on navigation. The Bun tests also run 100,000 inputs against a stalled transport without loading a browser.
