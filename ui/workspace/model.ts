import { onCleanup } from "solid-js";
import { createSolidStore } from "@adsq/solid-signal-store";
import type { MarketRoute } from "../market-route";
import type { ChartInterval } from "../market-stream";
import { catalog, marketSnapshot } from "../simulator";
import { bySymbol, catalogQuery, lastQuery, selectRows } from "../market-queries";

type State = {
  route: MarketRoute;
  phone: boolean;
  compact: boolean;
  theme: "dark" | "light";
  interval: ChartInterval;
  search: string;
  limit: number;
};

const pageSize = 48;
const symbols = catalog.map((item) => item.symbol);
const listed = new Set(symbols);
const popular = selectRows(["BTCUSDT", "ETHUSDT", "SOLUSDT"], (symbol) => listed.has(symbol));

/** State and memoized queries belong to one mounted workspace. */
export function createWorkspaceModel() {
  const state = createSolidStore<State>(
    {
      route: { kind: "home" },
      phone: false,
      compact: false,
      theme: "dark",
      interval: "5m",
      search: "",
      limit: pageSize,
    },
    "trading-lab-public",
  );
  onCleanup(() => state.destroy());
  const s = state.store;
  const draft = s.$draft;
  const directory = lastQuery(catalogQuery(catalog).query);
  const find = lastQuery((key: string) => bySymbol(catalog, key));
  const symbol = () => {
    const route = s.route();
    return route.kind === "instrument" ? route.symbol : "BTCUSDT";
  };
  return {
    s,
    symbols,
    listed,
    popular,
    symbol,
    selected: () => find(symbol()),
    market: () => marketSnapshot(symbol()),
    matches: () => directory(s.search()),
    sheet: () => s.phone() && s.route.kind() === "instrument",
    setRoute(route: MarketRoute) {
      draft.route = route;
    },
    setPhone(phone: boolean) {
      draft.phone = phone;
    },
    setCompact(compact: boolean) {
      draft.compact = compact;
    },
    setInterval(interval: ChartInterval) {
      draft.interval = interval;
    },
    toggleTheme() {
      draft.theme = s.theme() === "dark" ? "light" : "dark";
    },
    showMore() {
      draft.limit += pageSize;
    },
    search(value: string) {
      draft.search = value;
      draft.limit = pageSize;
    },
  };
}

export type WorkspaceModel = ReturnType<typeof createWorkspaceModel>;
