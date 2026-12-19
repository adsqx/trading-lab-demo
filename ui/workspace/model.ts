import { createEffect, onCleanup, on } from "solid-js";
import { createSolidStore } from "@adsq/solid-signal-store";
import type { MarketRoute } from "../market-route";
import type { ChartInterval } from "../market-stream";
import { createSpotFeed, emptySpot, type SpotSnapshot, type MarketLiveDiagnostics } from "../live-market-feed";
import { spotAvailable, spotInterval } from "../live-market-protocol";
import { catalog, marketSnapshot, quotes } from "../simulator";
import { bySymbol, catalogQuery, lastQuery, selectRows, orderDirectory, type DirectoryOrder } from "../market-queries";

type State = {
  route: MarketRoute;
  phone: boolean;
  compact: boolean;
  visitedChat: boolean;
  theme: "dark" | "light";
  interval: ChartInterval;
  dataSource: "demo" | "spot";
  spot: { key: string; value: SpotSnapshot };
  search: string;
  order: DirectoryOrder;
};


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
      visitedChat: false,
      theme: "dark",
      interval: "5m",
      dataSource: "demo",
      spot: { key: "", value: emptySpot },
      search: "",
      order: "default",
    },
    "trading-lab-public",
  );
  onCleanup(() => state.destroy());
  const s = state.store;
  const draft = s.$draft;
  const directory = lastQuery(catalogQuery(catalog).query);
  const sorted = lastQuery((order: DirectoryOrder) =>
    lastQuery((text: string) => orderDirectory(directory(text), order, quotes)));
  const find = lastQuery((key: string) => bySymbol(catalog, key));
  const symbol = () => {
    const route = s.route();
    return route.kind === "instrument" ? route.symbol : "BTCUSDT";
  };
  const chartInterval = () => s.dataSource() === "spot" ? spotInterval(s.interval()) : s.interval();
  const spotKey = () => {
    const route = s.route.kind(), pair = symbol();
    return s.dataSource() === "spot" && (route === "home" || route === "instrument") && spotAvailable(pair)
      ? pair + "|" + chartInterval() : "";
  };
  let active: ReturnType<typeof createSpotFeed> | undefined;
  let generation = 0;
  createEffect(on(spotKey, key => {
    draft.spot = { key, value: emptySpot };
    const pair = key.split("|")[0];
    if (!key || !spotAvailable(pair)) return;
    const owner = createSpotFeed(pair, spotInterval(chartInterval()), value => {
      draft.spot = { key, value };
    }, { generation: ++generation });
    active = owner;
    owner.start();
    onCleanup(() => { owner.stop(); if (active === owner) active = undefined; });
  }));

  return {
    s,
    chartInterval,
    spotSupported: () => spotAvailable(symbol()),
    spot: () => s.spot.key() === spotKey() ? s.spot.value() : emptySpot,
    spotDiagnostics: (): MarketLiveDiagnostics => active?.diagnostics() ?? (
      s.dataSource() === "demo" ? { source: "demo", status: "Symulacja", generation: "demo" } :
        { source: "fallback", status: spotAvailable(symbol()) ? "Poza widokiem instrumentu" : "Instrument poza zakresem Spot", generation: "idle" }
    ),
    selectSource(value: State["dataSource"]) {
      draft.dataSource = value;
    },
    symbols,
    listed,
    popular,
    symbol,
    selected: () => find(symbol()),
    market: () => marketSnapshot(symbol()),
    matches: () => sorted(s.order())(s.search()),
    sheet: () => s.phone() && s.route.kind() === "instrument",
    setRoute(route: MarketRoute) {
      draft.route = route;
      if (route.kind === "chat") draft.visitedChat = true;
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
    sort(order: DirectoryOrder) {
      draft.order = order;
    },
    search(value: string) {
      draft.search = value;
    },
  };
}

export type WorkspaceModel = ReturnType<typeof createWorkspaceModel>;
