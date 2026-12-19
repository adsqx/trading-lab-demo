import { PaperError } from './error';
import type { PortfolioEvent } from './ledger';

const MAX_CLIENTS = 64;
const MAX_CLIENTS_PER_SESSION = 4;
const MAX_CLIENT_QUEUE = 24;
const STREAM_TTL_MS = 5 * 60_000;

interface Subscriber { deliver(event: PortfolioEvent): void; stop(): void }

export class PaperEvents {
  private readonly subscribers = new Map<string, Set<Subscriber>>();
  private count = 0;
  get connections(): number { return this.count; }
  publish(id: string, event: PortfolioEvent): void {
    for (const listener of this.subscribers.get(id) ?? []) listener.deliver(event);
  }
  close(): void {
    for (const clients of this.subscribers.values()) for (const listener of clients) listener.stop();
  }
  stream(id: string, replay: PortfolioEvent[], signal: AbortSignal): ReadableStream<Uint8Array> {
    const present = this.subscribers.get(id);
    if (this.count >= MAX_CLIENTS || (present?.size ?? 0) >= MAX_CLIENTS_PER_SESSION) {
      throw new PaperError(429, 'STREAM_LIMIT', 'Uruchomiono zbyt wiele kart symulatora.');
    }
    const set = present ?? new Set<Subscriber>();
    const encoder = new TextEncoder();
    const queued: PortfolioEvent[] = replay.slice(-MAX_CLIENT_QUEUE);
    let last = queued.at(-1)?.version ?? -1, closed = false, didStart = false;
    let controller: ReadableStreamDefaultController<Uint8Array>;
    let heartbeat: ReturnType<typeof setInterval> | undefined, expiry: ReturnType<typeof setTimeout> | undefined;
    const send = (payload: string) => controller.enqueue(encoder.encode(payload));
    const flush = () => {
      if (closed) return;
      try {
        if (!didStart && (controller.desiredSize ?? 0) > 0) { didStart = true; send('retry: 3000\n: connected\n\n'); }
        while (queued.length && (controller.desiredSize ?? 0) > 0) {
          const e = queued.shift()!;
          send('id: ' + e.version + '\nevent: portfolio\ndata: ' + e.body + '\n\n');
        }
      } catch { stop(); }
    };
    const stop = () => {
      if (closed) return;
      closed = true;
      queued.length = 0;
      clearInterval(heartbeat);
      clearTimeout(expiry);
      signal.removeEventListener('abort', stop);
      if (set.delete(listener)) this.count--;
      if (set.size === 0) this.subscribers.delete(id);
      try { controller.close(); } catch { /* Already canceled. */ }
    };
    const listener: Subscriber = { deliver(e) {
      if (closed || e.version <= last) return;
      last = e.version;
      // Full authoritative snapshots permit coalescing for lagging consumers; no unbounded event queue.
      if (queued.length >= MAX_CLIENT_QUEUE) queued.length = 0;
      queued.push(e); flush();
    }, stop };
    return new ReadableStream<Uint8Array>({
      start: c => {
        controller = c;
        if (signal.aborted) { closed = true; controller.close(); return; }
        set.add(listener);
        this.subscribers.set(id, set);
        this.count++;
        signal.addEventListener('abort', stop, { once: true });
        expiry = setTimeout(stop, STREAM_TTL_MS);
        heartbeat = setInterval(() => {
          if (closed) return;
          flush();
          if (!queued.length && (controller.desiredSize ?? 0) > 0) {
            try { send(': heartbeat\n\n'); } catch { stop(); }
          }
        }, 8_000);
        flush();
      }, pull: flush, cancel: stop,
    });
  }
}
