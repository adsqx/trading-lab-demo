import {isPaperSymbol, paperSymbols, type PaperSide, type PaperSymbol} from "./intent";
import type { PaperFill, PaperOrder as Order, PaperPortfolio, PaperPosition } from "../../shared/paper-contract";
export type { PaperFill, PaperPortfolio } from "../../shared/paper-contract";
export type PaperOrder = Order & { expectedPortfolioId: string };

const decimal = /^\d{1,32}(?:\.\d{1,24})?$/;
const signedDecimal = /^-?\d{1,32}(?:\.\d{1,24})?$/;
const orderDecimal = /^\d{1,10}(?:\.\d{1,8})?$/;
const record = (value: unknown) =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
const version = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const date = (value: unknown): value is number =>
  version(value) && value > 0 && value <= 8_640_000_000_000_000;
const portfolioId = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const amount = (value: unknown, signed = false): value is string =>
  typeof value === "string" && (signed ? signedDecimal : decimal).test(value);

export function paperQuantity(value: string) {
  const clean = value.trim().replace(",", ".");
  return clean.length <= 19 && orderDecimal.test(clean) && /[1-9]/.test(clean) && Number(clean) <= 10_000 ? clean : null;
}

const pendingKey = "trading-lab.paper.pending.v1";

/** Preserve an unresolved acknowledgement across a refresh, never auto-submit it. */
export function savePaperRetry(order: PaperOrder | null) {
  try {
    if (order) sessionStorage.setItem(pendingKey, JSON.stringify(order));
    else sessionStorage.removeItem(pendingKey);
  } catch { /* browser storage can be disabled */ }
}

export function readPaperRetry(expectedPortfolioId: string): PaperOrder | null {
  try {
    const raw = sessionStorage.getItem(pendingKey);
    if (!raw || raw.length > 1024) return null;
    const value = record(JSON.parse(raw));
    if (!value || value.expectedPortfolioId !== expectedPortfolioId ||
        !isPaperSymbol(value.symbol) || (value.side !== "buy" && value.side !== "sell") ||
        typeof value.quantity !== "string" || paperQuantity(value.quantity) !== value.quantity ||
        typeof value.idempotencyKey !== "string" ||
        !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value.idempotencyKey)) return null;
    return {symbol:value.symbol, side:value.side, quantity:value.quantity, idempotencyKey:value.idempotencyKey, expectedPortfolioId};
  } catch { return null; }
}

export function parsePaperFill(value: unknown): PaperFill | null {
  const f = record(value);
  if (!f || typeof f.id !== "string" || f.id.length < 1 || f.id.length > 128 ||
      !isPaperSymbol(f.symbol) || (f.side !== "buy" && f.side !== "sell") ||
      !amount(f.quantity) || !amount(f.price) || !amount(f.notional) ||
      !date(f.at) || !date(f.quoteAt) || (f.source !== "binance-spot" && f.source !== "fixture") || !version(f.version)) return null;
  return {id:f.id, symbol:f.symbol, side:f.side, quantity:f.quantity, price:f.price, notional:f.notional,
    at:f.at, version:f.version, quoteAt:f.quoteAt, source:f.source};
}

export function parsePaperPortfolio(value: unknown): PaperPortfolio | null {
  const p = record(value);
  if (!p || p.currency !== "USDT" || !portfolioId(p.portfolioId) || !version(p.version) || !amount(p.cash) || !Array.isArray(p.positions) ||
      p.positions.length > paperSymbols.length || !Array.isArray(p.fills) || p.fills.length > 200) return null;
  const positions: PaperPosition[] = [];
  for (const raw of p.positions) {
    const row = record(raw);
    if (!row || !isPaperSymbol(row.symbol) || !amount(row.quantity) || !amount(row.costBasis) ||
        !amount(row.realizedPnl, true) || positions.some(item => item.symbol === row.symbol)) return null;
    positions.push({symbol:row.symbol, quantity:row.quantity, costBasis:row.costBasis, realizedPnl:row.realizedPnl});
  }
  const fills: PaperFill[] = [];
  for (const raw of p.fills) {
    const fill = parsePaperFill(raw);
    if (!fill || fill.version > p.version) return null;
    fills.push(fill);
  }
  return {portfolioId:p.portfolioId, version:p.version, cash:p.cash, currency:p.currency, positions, fills};
}

export class PaperTransportError extends Error {
  constructor(readonly code: string, readonly uncertain = false) {
    super(code);
    this.name = "PaperTransportError";
  }
}

export type PaperEventStatus = "connecting" | "connected" | "retrying" | "unavailable";
type PaperEndpoint = "/api/paper/session" | "/api/paper/orders";
type Listener = {
  status(status: PaperEventStatus): void;
  portfolio(portfolio: PaperPortfolio): void;
};

export class PaperClient {
  private stream?: EventSource;
  private requests = new Set<AbortController>();
  private disposed = false;

  async session() {
    const body = await this.request("/api/paper/session");
    const portfolio = parsePaperPortfolio(body.portfolio);
    if (body.mode !== "paper" || !portfolio) throw new PaperTransportError("UNAVAILABLE");
    return portfolio;
  }

  async order(order: PaperOrder) {
    const body = await this.request("/api/paper/orders", order);
    const fill = parsePaperFill(body.fill);
    const portfolio = parsePaperPortfolio(body.portfolio);
    if (!fill || !portfolio || fill.version > portfolio.version || fill.symbol !== order.symbol ||
        fill.side !== order.side || portfolio.portfolioId !== order.expectedPortfolioId || typeof body.replayed !== "boolean") {
      throw new PaperTransportError("UNKNOWN_RESULT", true);
    }
    return {fill, portfolio, replayed:body.replayed};
  }

  watch(listener: Listener) {
    this.stream?.close();
    if (this.disposed || typeof EventSource !== "function") {
      listener.status("retrying");
      return;
    }
    listener.status("connecting");
    const stream = new EventSource("/api/paper/events");
    this.stream = stream;
    stream.onopen = () => { if (this.stream === stream) listener.status("connected"); };
    stream.onerror = () => { if (this.stream === stream) listener.status(stream.readyState === EventSource.CLOSED ? "unavailable" : "retrying"); };
    stream.addEventListener("portfolio", event => {
      if (this.stream !== stream || typeof event.data !== "string" || event.data.length > 150_000) return;
      let raw: unknown;
      try { raw = JSON.parse(event.data); } catch { return; }
      const payload = record(raw);
      const portfolio = parsePaperPortfolio(payload?.portfolio ?? raw);
      if (portfolio && (!event.lastEventId || event.lastEventId === String(portfolio.version))) listener.portfolio(portfolio);
    });
  }

  dispose() {
    this.disposed = true;
    this.stream?.close();
    this.stream = undefined;
    for (const controller of this.requests) controller.abort();
    this.requests.clear();
  }

  private async request(path: PaperEndpoint, order?: PaperOrder) {
    if (this.disposed) throw new PaperTransportError("UNAVAILABLE", !!order);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 14_000);
    this.requests.add(controller);
    try {
      const response = await fetch(path, {
        method: order ? "POST" : "GET",
        headers: order ? {"Accept":"application/json","Content-Type":"application/json"} : {"Accept":"application/json"},
        body: order ? JSON.stringify(order) : undefined,
        credentials: "same-origin", cache: "no-store", redirect: "error", signal: controller.signal,
      });
      if (!response.headers.get("content-type")?.startsWith("application/json")) {
        throw new PaperTransportError(order ? "UNKNOWN_RESULT" : "UNAVAILABLE", !!order);
      }
      const raw = record(await response.json());
      if (response.ok && raw) return raw;
      const code = record(raw?.error)?.code;
      if (typeof code === "string" && /^(?:[A-Z_]{1,48})$/.test(code)) {
        // An unknown 5xx could have happened after the write; replay the same key.
        throw new PaperTransportError(code, !!order && response.status >= 500 && code !== "QUOTE_UNAVAILABLE");
      }
      throw new PaperTransportError(order ? "UNKNOWN_RESULT" : "UNAVAILABLE", !!order);
    } catch (error) {
      if (error instanceof PaperTransportError) throw error;
      throw new PaperTransportError(order ? "UNKNOWN_RESULT" : "UNAVAILABLE", !!order);
    } finally {
      clearTimeout(timeout);
      this.requests.delete(controller);
    }
  }
}
