import { JsnqPipeline, where, type JsonLike } from "@adsq/jsnq";
import type { Instrument } from "./market-catalog";
import type { AnalyticsPoint, MarketAnalyticsRow } from "./analytics-source";
import type { Quote } from "./simulator";

// A market query targets rows, not their children. Never walk into nested
// metadata, mutate the input order, or allocate paths for read-only results.
const options = { maxDepth: 1, returnPaths: false, buildMeta: false } as const;

// With depth 1 the only candidates are the root array and its immediate rows.
// Compare by identity so that array-valued rows are not mistaken for the root.
function isRow<T extends JsonLike>(root: T[], candidate: T | T[]): candidate is T {
  return candidate !== root;
}

function matchedRows<T extends JsonLike>(root: T[], pipeline: JsnqPipeline<T | T[]>): T[] {
  const rows: T[] = [];
  for (const { data } of pipeline.all()) if (isRow(root, data)) rows.push(data);
  return rows;
}

export function selectRows<T extends JsonLike>(rows: T[], accept: (row: T) => boolean): T[] {
  const pipeline = new JsnqPipeline<T | T[]>(rows, options)
    .pipe(where((row: T | T[]) => isRow(rows, row) && accept(row)));
  return matchedRows(rows, pipeline);
}

export function bySymbol<T extends { symbol: string } & JsonLike>(rows: T[], symbol: string) {
  return new JsnqPipeline(rows, options).pipe(where("symbol", "===", symbol)).first<T>() ?? undefined;
}

const normalize = (value: string) => value.normalize("NFKC").toUpperCase();

/** One immutable catalog snapshot. Build a replacement index if the feed changes. */
const catalogs = new WeakMap<Instrument[], ReturnType<typeof indexCatalog>>();
export function catalogQuery(catalog: Instrument[]) {
  let index = catalogs.get(catalog);
  if (!index) catalogs.set(catalog, index = indexCatalog(catalog));
  return index;
}

function indexCatalog(catalog: Instrument[]) {
  const searchable = catalog.map(row => ({
    row,
    terms: normalize([row.symbol, row.baseAsset, row.quoteAsset, row.contractType].join(" ")),
  }));
  function query(text: string) {
    const terms = normalize(text).match(/[^\s/_-]+/gu);
    if (!terms) return catalog;
    type SearchRow = (typeof searchable)[number];
    let pipeline = new JsnqPipeline<SearchRow | SearchRow[]>(searchable, options);
    for (const word of terms) pipeline = pipeline.pipe(where("terms", "includes", word));
    return matchedRows(searchable, pipeline).map(({ row }) => row);
  }
  function suggest(text: string) {
    const key = text.trim().toUpperCase();
    if (!key) return catalog.slice(0, 5);
    const matches = query(key);
    if (matches === catalog) return catalog.slice(0, 6);
    const priority = (s: string) => s === key ? 0 : s === key + "USDT" ? 1 : s.startsWith(key) ? 2 : 3;
    // JSNQ selects; native stable ordering retains the original order of ties.
    return matches.sort((a,b) => priority(a.symbol) - priority(b.symbol)).slice(0, 6);
  }
  return { query, suggest };
}

/** Scope cache to one consumer of immutable input snapshots, not to the app. */
export function lastQuery<K, V>(read: (key: K) => V) {
  let last: { key: K; value: V } | undefined;
  return (key: K) => {
    if (!last || key !== last.key) last = {key, value: read(key)};
    return last.value;
  };
}

export type Rank = "range" | "gainers" | "losers";
export function rankMarket(rows: MarketAnalyticsRow[], rank: Rank, text: string) {
  const q = normalize(text).trim();
  const score = (row: MarketAnalyticsRow) => rank === "range" ? row.rangePct :
    rank === "gainers" ? row.changePct : -row.changePct;
  const matches = selectRows(rows, r => r.symbol.includes(q) && (rank === "range" || !!q || score(r) > 0));
  return matches.sort((a,b) => score(b) - score(a) || a.symbol.localeCompare(b.symbol)).slice(0, 12);
}

export function trendPoints(rows: AnalyticsPoint[]) {
  return selectRows(rows, row => Number.isFinite(row.price) && Number.isFinite(row.time))
    .sort((a,b) => a.time - b.time);
}

// A pulse only shows the first three per category, not full rankings. Insert
// after existing ties, preserving the original stable-sort order in O(n).
function lead(list: Quote[], quote: Quote, score: (q: Quote) => number) {
  const value = score(quote);
  let i = 0;
  while (i < list.length && score(list[i]) >= value) i++;
  if (i >= 3) return;
  list.splice(i, 0, quote);
  if (list.length > 3) list.pop();
}
const change = (q: Quote) => Number(q.change);
const loss = (q: Quote) => -Number(q.change);
const turnover = (q: Quote) => Number(q.quoteVolume);

export function pulseRanking(quotes: Map<string, Quote>, listed: Set<string>, favorites: readonly string[]) {
  const all = selectRows([...quotes.values()], q => listed.has(q.symbol));
  const up: Quote[] = [], down: Quote[] = [], volume: Quote[] = [];
  let rising = 0, falling = 0, flat = 0;
  for (const q of all) {
    if (q.symbol.endsWith("USDT") && turnover(q) > 0) lead(volume, q, turnover);
    if (!q.change || !Number.isFinite(change(q))) continue;
    if (change(q) > 0) { rising++; lead(up, q, change); }
    else if (change(q) < 0) { falling++; lead(down, q, loss); }
    else flat++;
  }
  const watched = selectRows(favorites.slice(0, 3), symbol => quotes.has(symbol));
  return {up, down, volume, rising, falling, flat, count: rising + falling + flat,
    watch: watched.map(symbol => quotes.get(symbol)!)};
}

export type DirectoryOrder = "default" | "symbol" | "gainers" | "losers" | "volume";

export function orderDirectory(rows: Instrument[], order: DirectoryOrder, quotes: ReadonlyMap<string, Quote>) {
  if (order === "default") return rows;
  const symbolOrder = (a: Instrument, b: Instrument) => a.symbol.localeCompare(b.symbol);
  if (order === "symbol") return rows.slice().sort(symbolOrder);
  const score = (row: Instrument) => {
    const q = quotes.get(row.symbol);
    if (!q) return -Infinity;
    return order === "volume" ? turnover(q) : order === "gainers" ? change(q) : -change(q);
  };
  return rows.slice().sort((a,b) => score(b) - score(a) || symbolOrder(a,b));
}
