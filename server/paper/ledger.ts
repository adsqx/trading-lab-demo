import { Database } from 'bun:sqlite';
import { randomUUID } from 'node:crypto';
import { isPaperSymbol, type PaperFill, type PaperFillResult, type PaperOrder, type PaperPortfolio, type PaperPosition, type PaperSide, type PaperSymbol, type SimulatedExecution } from '../../shared/paper-contract';
import { PaperError } from './error';
import { amount, MAX_CASH, MAX_QUANTITY, SCALE, units } from './fixed';
import { isFreshQuote, type QuoteSource, type ServerQuote } from './quotes';

const DAY = 86_400_000;
export const SESSION_MAX_AGE_SECONDS = 7 * DAY / 1000;
const MAX_SESSIONS = 512;
const MAX_FILLS_PER_SESSION = 512;
const RECENT_FILLS = 24;
const OUTBOX_SIZE = 24;
const START_CASH = 10_000n * SCALE;

type SessionRow = { cash: bigint; version: bigint; expires_at: bigint };
type PositionRow = { symbol: PaperSymbol; quantity: bigint; cost_basis: bigint; realized: bigint };
type FillRow = { id: string; symbol: PaperSymbol; side: PaperSide; quantity: bigint; price: bigint; notional: bigint; quote_at: bigint; source: PaperFill['source']; traded_at: bigint; version: bigint };
type EventRow = { body: string; version: bigint };
export type PortfolioEvent = { version: number; body: string };

function mapFill(r: FillRow): PaperFill {
  return { id: r.id, symbol: r.symbol, side: r.side, quantity: amount(r.quantity), price: amount(r.price), notional: amount(r.notional),
    quoteAt: Number(r.quote_at), source: r.source, at: Number(r.traded_at), version: Number(r.version) };
}
function mapPosition(r: PositionRow): PaperPosition {
  return { symbol: r.symbol, quantity: amount(r.quantity), costBasis: amount(r.cost_basis), realizedPnl: amount(r.realized) };
}
const deadSession = () => new PaperError(401, 'SESSION_REQUIRED', 'Uruchom lub odśwież sesję portfela.');

export class PaperLedger {
  private readonly db: Database;
  private readonly now: () => number;
  constructor(file: string, now: () => number = Date.now) {
    this.now = now;
    this.db = new Database(file, { strict: true, safeIntegers: true, create: true });
    this.db.exec(`
      PRAGMA journal_mode=WAL;
      PRAGMA foreign_keys=ON;
      PRAGMA synchronous=FULL;
      PRAGMA busy_timeout=1000;
      PRAGMA wal_autocheckpoint=256;
      PRAGMA journal_size_limit=8388608;
      CREATE TABLE IF NOT EXISTS paper_sessions (
        id TEXT PRIMARY KEY, expires_at INTEGER NOT NULL, cash INTEGER NOT NULL CHECK(cash >= 0), version INTEGER NOT NULL CHECK(version >= 0)
      ) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS paper_expiry ON paper_sessions(expires_at);
      CREATE TABLE IF NOT EXISTS paper_positions (
        session_id TEXT NOT NULL REFERENCES paper_sessions ON DELETE CASCADE,
        symbol TEXT NOT NULL, quantity INTEGER NOT NULL CHECK(quantity >= 0), cost_basis INTEGER NOT NULL CHECK(cost_basis >= 0),
        realized INTEGER NOT NULL, PRIMARY KEY(session_id,symbol)
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS paper_fills (
        session_id TEXT NOT NULL REFERENCES paper_sessions ON DELETE CASCADE,
        version INTEGER NOT NULL, id TEXT NOT NULL, idem TEXT NOT NULL, symbol TEXT NOT NULL, side TEXT NOT NULL,
        quantity INTEGER NOT NULL, price INTEGER NOT NULL, notional INTEGER NOT NULL, quote_at INTEGER NOT NULL, source TEXT NOT NULL, traded_at INTEGER NOT NULL,
        PRIMARY KEY(session_id,version), UNIQUE(session_id,idem)
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS paper_events (
        session_id TEXT NOT NULL REFERENCES paper_sessions ON DELETE CASCADE,
        version INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY(session_id,version)
      ) WITHOUT ROWID;
    `);
  }
  close(): void { this.db.close(); }

  hasSession(id: string): boolean { return !!this.session(id); }
  private session(id: string): SessionRow | null {
    return this.db.query<SessionRow, [string, number]>('SELECT cash, version, expires_at FROM paper_sessions WHERE id=? AND expires_at>?').get(id, this.now());
  }
  createSession(id: string): PaperPortfolio {
    return this.db.transaction(() => {
      const now = this.now();
      this.db.query('DELETE FROM paper_sessions WHERE expires_at<=?').run(now);
      const row = this.db.query<{ n: bigint }, []>('SELECT COUNT(*) AS n FROM paper_sessions').get();
      if (row && row.n >= BigInt(MAX_SESSIONS)) throw new PaperError(503, 'SESSION_LIMIT', 'Serwer symulatora osiągnął limit sesji.');
      this.db.query('INSERT INTO paper_sessions (id,expires_at,cash,version) VALUES (?,?,?,0)').run(id, now + SESSION_MAX_AGE_SECONDS * 1000, START_CASH);
      return this.snapshot(id);
    }).immediate();
  }
  snapshot(id: string): PaperPortfolio {
    const s = this.session(id);
    if (!s) throw deadSession();
    const positions = this.db.query<PositionRow, [string]>('SELECT symbol,quantity,cost_basis,realized FROM paper_positions WHERE session_id=? ORDER BY symbol').all(id);
    const fills = this.db.query<FillRow, [string, number]>('SELECT * FROM paper_fills WHERE session_id=? ORDER BY version DESC LIMIT ?').all(id, RECENT_FILLS);
    return { portfolioId: id.slice(0, 24), version: Number(s.version), cash: amount(s.cash), currency: 'USDT', positions: positions.map(mapPosition), fills: fills.map(mapFill) };
  }
  replay(id: string, after?: number): PortfolioEvent[] {
    const portfolio = this.snapshot(id);
    if (after === portfolio.version) return [];
    const current = [{ version: portfolio.version, body: JSON.stringify(portfolio) }];
    if (after === undefined || after < 0 || after > portfolio.version || portfolio.version - after > OUTBOX_SIZE) return current;
    const rows = this.db.query<EventRow, [string, number]>('SELECT body,version FROM paper_events WHERE session_id=? AND version>? ORDER BY version').all(id, after);
    if (rows.length !== portfolio.version - after || Number(rows[0]?.version) !== after + 1) return current;
    return rows.map(({ version, body }) => ({ version: Number(version), body }));
  }

  private findFill(id: string, order: PaperOrder, quantity: bigint): FillRow | null {
    const row = this.db.query<FillRow, [string, string]>('SELECT * FROM paper_fills WHERE session_id=? AND idem=?').get(id, order.idempotencyKey);
    if (row && (row.symbol !== order.symbol || row.side !== order.side || row.quantity !== quantity)) {
      throw new PaperError(409, 'IDEMPOTENCY_CONFLICT', 'Ten identyfikator należy do innej transakcji.');
    }
    return row;
  }
  replayOrder(id: string, order: PaperOrder, quantity: bigint): PaperFillResult | null {
    if (!this.hasSession(id)) throw deadSession();
    const old = this.findFill(id, order, quantity);
    return old && { fill: mapFill(old), portfolio: this.snapshot(id), replayed: true };
  }
  settle(id: string, order: PaperOrder, quantity: bigint, quote: ServerQuote): PaperFillResult {
    return this.db.transaction(() => {
      const s = this.session(id);
      if (!s) throw deadSession();
      const old = this.findFill(id, order, quantity);
      if (old) return { fill: mapFill(old), portfolio: this.snapshot(id), replayed: true };
      if (s.version >= BigInt(MAX_FILLS_PER_SESSION)) throw new PaperError(429, 'FILL_LIMIT', 'Osiągnięto limit transakcji w tej sesji.');
      const now = this.now();
      if (!isFreshQuote(quote, now)) throw new PaperError(503, 'QUOTE_UNAVAILABLE', 'Brak świeżej ceny Binance Spot. Nie zapisano transakcji.');
      const position = this.db.query<PositionRow, [string, string]>('SELECT symbol,quantity,cost_basis,realized FROM paper_positions WHERE session_id=? AND symbol=?').get(id, order.symbol);
      let held = position?.quantity ?? 0n, basis = position?.cost_basis ?? 0n, realized = position?.realized ?? 0n, cash = s.cash;
      const gross = quote.price * quantity;
      // Conservative rounding to the smallest representable cash unit; never creates cash in a round trip.
      const notional = order.side === 'buy' ? (gross + SCALE - 1n) / SCALE : gross / SCALE;
      if (notional <= 0n || notional > MAX_CASH) throw new PaperError(400, 'INVALID_ORDER', 'Wartość transakcji jest poza zakresem symulatora.');
      if (order.side === 'buy') {
        if (cash < notional) throw new PaperError(409, 'INSUFFICIENT_FUNDS', 'Za mało testowych USDT.');
        if (held + quantity > MAX_QUANTITY || basis + notional > MAX_CASH) throw new PaperError(409, 'POSITION_LIMIT', 'Osiągnięto limit wielkości pozycji.');
        cash -= notional; held += quantity; basis += notional;
      } else {
        if (held < quantity) throw new PaperError(409, 'INSUFFICIENT_POSITION', 'Nie masz wystarczającej ilości tego instrumentu.');
        if (cash + notional > MAX_CASH) throw new PaperError(409, 'POSITION_LIMIT', 'Osiągnięto limit wartości portfela.');
        const soldBasis = quantity === held ? basis : basis * quantity / held;
        cash += notional; held -= quantity; basis -= soldBasis; realized += notional - soldBasis;
      }
      const version = s.version + 1n, fillId = randomUUID();
      this.db.query('UPDATE paper_sessions SET cash=?,version=? WHERE id=?').run(cash, version, id);
      this.db.query(`INSERT INTO paper_positions (session_id,symbol,quantity,cost_basis,realized) VALUES (?,?,?,?,?)
        ON CONFLICT(session_id,symbol) DO UPDATE SET quantity=excluded.quantity,cost_basis=excluded.cost_basis,realized=excluded.realized`).run(id, order.symbol, held, basis, realized);
      this.db.query('INSERT INTO paper_fills (session_id,version,id,idem,symbol,side,quantity,price,notional,quote_at,source,traded_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(id, version, fillId, order.idempotencyKey, order.symbol, order.side, quantity, quote.price, notional, quote.at, quote.source, now);
      const portfolio = this.snapshot(id);
      this.db.query('INSERT INTO paper_events (session_id,version,body) VALUES (?,?,?)').run(id, version, JSON.stringify(portfolio));
      this.db.query('DELETE FROM paper_events WHERE session_id=? AND version<=?').run(id, version - BigInt(OUTBOX_SIZE));
      return { fill: portfolio.fills[0]!, portfolio, replayed: false };
    }).immediate();
  }
}

export function validateOrder(body: unknown): PaperOrder {
  const invalid = () => new PaperError(400, 'INVALID_ORDER', 'Podaj instrument, stronę i dodatnią ilość z maksymalnie 8 miejscami po przecinku.');
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
  const data = body as Record<string, unknown>;
  if (Object.keys(data).some(k => !['symbol', 'side', 'quantity', 'idempotencyKey', 'expectedPortfolioId'].includes(k)) ||
    (data.expectedPortfolioId !== undefined && (typeof data.expectedPortfolioId !== 'string' || !/^[a-f0-9]{24}$/.test(data.expectedPortfolioId))) ||
    !isPaperSymbol(data.symbol) || (data.side !== 'buy' && data.side !== 'sell') ||
    typeof data.idempotencyKey !== 'string' || !/^[a-zA-Z0-9_-]{16,80}$/.test(data.idempotencyKey)) throw invalid();
  const quantity = units(data.quantity);
  if (quantity === null || quantity <= 0n || quantity > MAX_QUANTITY) throw invalid();
  return { symbol: data.symbol, side: data.side, quantity: amount(quantity), idempotencyKey: data.idempotencyKey,
    ...(typeof data.expectedPortfolioId === 'string' ? { expectedPortfolioId: data.expectedPortfolioId } : {}) };
}

export class PaperExecution implements SimulatedExecution<string, PaperOrder, PaperFillResult> {
  readonly mode = 'paper';
  constructor(private readonly ledger: PaperLedger, private readonly quotes: QuoteSource, private readonly now: () => number = Date.now) {}
  async place(sessionId: string, intent: PaperOrder): Promise<PaperFillResult> {
    const order = validateOrder(intent), quantity = units(order.quantity)!;
    if (order.expectedPortfolioId && order.expectedPortfolioId !== sessionId.slice(0, 24)) {
      throw new PaperError(409, 'PORTFOLIO_CHANGED', 'Portfel się zmienił. Odśwież stan i ponownie potwierdź transakcję.');
    }
    const old = this.ledger.replayOrder(sessionId, order, quantity);
    if (old) return old;
    const price = await this.quotes.quote(order.symbol);
    if (!isFreshQuote(price, this.now())) throw new PaperError(503, 'QUOTE_UNAVAILABLE', 'Brak świeżej ceny Binance Spot. Nie zapisano transakcji.');
    return this.ledger.settle(sessionId, order, quantity, price);
  }
}
