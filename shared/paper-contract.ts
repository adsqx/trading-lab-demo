export const PAPER_SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'] as const;
export type PaperSymbol = typeof PAPER_SYMBOLS[number];
export const isPaperSymbol = (s: unknown): s is PaperSymbol =>
  typeof s === 'string' && (PAPER_SYMBOLS as readonly string[]).includes(s);
export type PaperSide = 'buy' | 'sell';
export interface PaperOrder {
  symbol: PaperSymbol;
  side: PaperSide;
  quantity: string;
  idempotencyKey: string;
  expectedPortfolioId?: string;
}
export interface PaperFill {
  id: string;
  symbol: PaperSymbol;
  side: PaperSide;
  quantity: string;
  price: string;
  notional: string;
  quoteAt: number;
  source: 'binance-spot' | 'fixture';
  at: number;
  version: number;
}
export interface PaperPosition {
  symbol: PaperSymbol;
  quantity: string;
  costBasis: string;
  realizedPnl: string;
}
export interface PaperPortfolio {
  portfolioId: string;
  version: number;
  cash: string;
  currency: 'USDT';
  positions: PaperPosition[];
  fills: PaperFill[];
}
export interface PaperSession { mode: 'paper'; created: boolean; portfolio: PaperPortfolio }
export interface PaperFillResult { fill: PaperFill; portfolio: PaperPortfolio; replayed: boolean }
export interface PaperApiError { error: { code: string; message: string } }
// Configuration attaches an approved simulation engine once on the server. An order payload cannot select an engine.
export type SimulationMode = 'paper' | 'binance-demo';
export interface SimulatedExecution<Context, Intent, Result> {
  readonly mode: SimulationMode;
  place(context: Context, intent: Intent): Promise<Result>;
}
