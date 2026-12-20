import { For, Show, type JSX } from "solid-js";
import { ActionLink } from "./controls";

export type AnalyticsView = "market" | "account";
const views = [
  { id: "market", label: "Rynek", detail: "Notowania, ruchy i ranking par", icon: () => <path d="M3 16l5-5 4 3 6-7m-5 0h5v5M3 20h17"/> },
  { id: "account", label: "Moje transakcje", detail: "Portfel, wyniki i wykonania", icon: () => <><rect x="3" y="6" width="17" height="13" rx="3"/><path d="M4 10V7l11-3m5 7h-5a2 2 0 0 0 0 4h5m-4-2h.01"/></> },
] satisfies { id: AnalyticsView; label: string; detail: string; icon: () => JSX.Element }[];

export const analyticsNumber = new Intl.NumberFormat("pl-PL",{maximumFractionDigits:2});
export const analyticsPrice = new Intl.NumberFormat("pl-PL",{maximumSignificantDigits:9});
export const analyticsClock = new Intl.DateTimeFormat("pl-PL",{dateStyle:"short",timeStyle:"short"});
export const analyticsNum = (value: number | null | undefined, fmt = analyticsNumber) =>
  typeof value === "number" && Number.isFinite(value) ? fmt.format(value) : "—";
export const analyticsTone = (value: number | null | undefined) =>
  value == null ? "" : value > 0 ? "gain" : value < 0 ? "loss" : "";
export const analyticsMoney = (value: number | null | undefined, currency: string) =>
  value == null ? "—" : analyticsNum(value) + " " + currency;

export function AnalyticsTabs(props: {view: AnalyticsView; select: (view: AnalyticsView) => void; market: JSX.Element; account: JSX.Element}) {
  const tabs: Partial<Record<AnalyticsView, HTMLButtonElement>> = {};
  function key(event: KeyboardEvent) {
    const next = event.key === "Home" ? "market" : event.key === "End" ? "account" :
      event.key === "ArrowRight" || event.key === "ArrowLeft" ? (props.view === "market" ? "account" : "market") : null;
    if (next === null) return;
    event.preventDefault();
    props.select(next);
    tabs[next]?.focus();
  }
  return <>
    <div role="tablist" aria-label="Widok analityki" class="analytics-tabs">
      <For each={views}>{view => (
        <button type="button" ref={element => { tabs[view.id] = element; }} role="tab"
          id={"analytics-tab-" + view.id} aria-selected={props.view === view.id}
          aria-controls={"analytics-panel-" + view.id} tabIndex={props.view === view.id ? 0 : -1}
          onClick={() => props.select(view.id)} onKeyDown={key}>
          <span class="analytics-tab-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{view.icon()}</svg></span>
          <span class="analytics-tab-copy"><strong>{view.label}</strong><small>{view.detail}</small></span>
        </button>
      )}</For>
    </div>
    <div id="analytics-panel-market" role="tabpanel" aria-labelledby="analytics-tab-market" class="analytics-tab-panel" hidden={props.view !== "market"}>
      <Show when={props.view === "market"}>{props.market}</Show>
    </div>
    <div id="analytics-panel-account" role="tabpanel" aria-labelledby="analytics-tab-account" class="analytics-tab-panel" hidden={props.view !== "account"}>
      <Show when={props.view === "account"}>{props.account}</Show>
    </div>
  </>;
}

export function AnalyticsMetric(props: {label: string; value: string; detail: string; tone?: string}) {
  return <article class="analytics-metric"><span>{props.label}</span><strong class={props.tone}>{props.value}</strong><small>{props.detail}</small></article>;
}

export function AnalyticsSourceBadge(props: {source: string; detail: string; state?: string}) {
  return <div class="analytics-provenance">
    <strong>{props.source}</strong><span>{props.detail}</span>
    <Show when={props.state}><span role="status">{props.state}</span></Show>
  </div>;
}

export type AnalyticsFill = {id: string; at: number; symbol: string; side: "BUY" | "SELL"; price: number|null; quantity: number|null; annotation: string};
export function AnalyticsFills(props: {rows: readonly AnalyticsFill[]; description: string; lastColumn: string; empty: string}) {
  return <article class="analytics-card analytics-fills">
    <header><div><h2>Ostatnie wykonania</h2><p>{props.description}</p></div></header>
    <div class="analytics-table-scroll" tabIndex={0} role="region" aria-label="Tabela wykonań">
      <table><thead><tr><th scope="col">Instrument i czas</th><th scope="col">Strona</th><th scope="col">Cena i ilość</th><th scope="col">{props.lastColumn}</th></tr></thead>
        <tbody><For each={props.rows} fallback={<tr><td colspan={4}>{props.empty}</td></tr>}>{trade => <tr>
          <th scope="row"><b>{trade.symbol}</b><small>{analyticsClock.format(trade.at)}</small></th>
          <td class={trade.side === "BUY" ? "gain" : "loss"}>{trade.side === "BUY" ? "Kupno" : "Sprzedaż"}</td>
          <td><span>{analyticsNum(trade.price, analyticsPrice)}</span><small>{analyticsNum(trade.quantity, analyticsPrice)} szt.</small></td>
          <td>{trade.annotation}</td>
        </tr>}</For></tbody>
      </table>
    </div>
  </article>;
}

export function AnalyticsAccountEmpty(props: {title: string; description: string; ordersHref?: string; openOrders?: (event: MouseEvent) => void}) {
  return <article class="analytics-card analytics-empty">
    <h2>{props.title}</h2><p>{props.description}</p>
    <Show when={props.ordersHref}>{href => <ActionLink class="analytics-open-orders" href={href()} onClick={props.openOrders}>Przejdź do zleceń</ActionLink>}</Show>
  </article>;
}
