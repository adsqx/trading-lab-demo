import { createMemo, For, Show, type Accessor } from "solid-js";
import { marketSlots } from "./row-slots";
import { createMarketWindow } from "./market-window";
import { ActionLink } from "../controls";
import { isPaperSymbol, paperIntentPath } from "../paper/intent";
import "../paper/market-paper.css";
import { MarketChart } from "../ChartControls";
import { MarketTools, MarketListing } from "../MarketListing";
import { catalog, quotes, traces } from "../simulator";
import { marketPath } from "../market-route";
import { format as f, tone } from "../model";
import type { WorkspaceRouter } from "../routing/router";
import type { WorkspaceModel } from "./model";
import { SpotMode, spotPriceStatus } from "./SpotMode";

export function MarketDirectory(props: {
  model: WorkspaceModel;
  router: WorkspaceRouter;
}) {
  const { s, search, sort } = props.model;
  const matches = createMemo(props.model.matches);
  const strategy = new URLSearchParams(location.search).get("market-scroll");
  const view = createMarketWindow(() => matches().length, strategy === "auto");
  const pool = strategy === "pool";
  const slots = pool ? marketSlots(view.indexes) : undefined;
  const { href, open } = props.router;
  const renderRow = (index: Accessor<number>) => {
    const item = () => matches()[index()];
    return (
      <li class="public-market-row" ref={el=>view.observe(el,index)} aria-posinset={index()+1} aria-setsize={matches().length}
        style={{top: view.top(index())}}>
        <a class="directory-link" href={href(marketPath(item().symbol))}
          onFocus={() => view.pin(index())} onBlur={() => view.unpin(index())}
          onKeyDown={event => view.navigate(event, index())}
          onClick={event => open(event, marketPath(item().symbol))}>
          <MarketListing item={item()} quote={quotes.get(item().symbol)}
            samples={traces.get(item().symbol)} />
        </a>
      </li>
    );
  };
  return (
    <section
      class="markets-directory-panel"
      aria-label="Rynki w symulatorze"
    >
      <div class="markets-menu markets-full public-market-list">
        <MarketTools
          id="public-market-search"
          query={s.search()}
          count={matches().length}
          total={catalog.length}
          order={s.order()}
          onSort={order => { sort(order); view.reset(); }}
          onQuery={text => { search(text); view.reset(); }}
        />
        <ul class="markets-list" aria-label="Instrumenty w symulatorze" ref={view.ref}
          data-window-kind={strategy==="auto"?view.kind():undefined} data-windowed={view.windowed() || undefined} style={{height: view.height()}}>
          <Show when={pool} fallback={<For each={view.indexes()}>{i => renderRow(() => i)}</For>}>
            <For each={slots!()}>{({index}) => renderRow(index)}</For>
          </Show>
        </ul>
        <Show when={!matches().length}>
          <p role="status" class="markets-note">
            Nie znaleziono pasujących instrumentów.
          </p>
        </Show>
      </div>
    </section>
  );
}

export function MarketPanel(props: { model: WorkspaceModel; router: WorkspaceRouter }) {
  const { s, market, symbol, selected, sheet, setInterval, spot, chartInterval, spotSupported } = props.model;
  const symbolForPaper = () => {
    const value = symbol();
    return isPaperSymbol(value) ? value : null;
  };
  const live = () => s.dataSource() === "spot";
  const values = () => live() ? spot().ticker : market();
  const status = () => live() ? spotPriceStatus(spot()) : "symulacja";
  return (
    <>
      <SpotMode model={props.model} />
      <Show when={!live() || spotSupported()}>
        <section class="card graph public-demo-graph" aria-label="Wykres rynku">
          <header class="card-head">
            <b>{symbol()}</b>
            <span class="spot-source-status">Cena: {status()}</span>
          </header>
          <div class="price">
            <strong>{f(values()?.lastPrice, 10)}</strong>
            <small>{live() ? "USDT" : selected()?.quoteAsset}</small>
            <span class={tone(values()?.priceChangePercent)}>
              {values()?.priceChangePercent == null ? "—" : f(values()?.priceChangePercent) + "%"}
            </span>
            <small class="mobile-quote-state">{status()}</small>
          </div>
          <MarketChart
            symbol={symbol()}
            interval={chartInterval()}
            source={live() ? "spot" : undefined}
            rows={live() ? spot().rows : undefined}
            onInterval={setInterval}
            tall={sheet()}
            theme={s.theme()}
          />
          <div class="market-strip">
            <span>
              24H MAX <b>{f(values()?.highPrice)}</b>
            </span>
            <span>
              24H MIN <b>{f(values()?.lowPrice)}</b>
            </span>
            <span>
              OBRÓT 24H <b>{f(values()?.quoteVolume, 0)}</b>
            </span>
          </div>
          <Show when={symbolForPaper()}>{instrument=>
            <div class="paper-market-intents" role="group" aria-label="Symulowane zlecenia">
              <For each={["buy", "sell"] as const}>{side=>{
                const path = () => paperIntentPath(instrument(), side);
                return <ActionLink href={props.router.href(path())} onClick={event=>props.router.open(event,path())}>
                  {side === "buy" ? "Kup w symulacji" : "Sprzedaj w symulacji"}
                </ActionLink>;
              }}</For>
            </div>
          }</Show>
        </section>

      </Show>
    </>
  );
}


/** Context widget for both terminal routes; source and instrument are live inputs. */
export function MarketDepth(props: { model: WorkspaceModel }) {
  const { market, spot, s } = props.model;
  const live = () => s.dataSource() === "spot";
  const book = () => live() ? spot().book : market();
  return (
        <section class="card public-depth">
          <header class="card-head">
            <b>Arkusz zleceń</b>
            <span class="spot-source-status">{live() ? "Binance Spot · Top 5 · REST" : "Top 5 · symulacja"}</span>
          </header>
          <div class="public-depth-grid">
            <div>
              <h3>Kupno</h3>
              <For each={book()?.bids?.slice(0, 5)} fallback={<p>Brak danych.</p>}>
                {(level) => (
                  <div class="book-row bid">
                    <span>{f(level.price, 10)}</span>
                    <span>{f(level.quantity, 6)}</span>
                  </div>
                )}
              </For>
            </div>
            <div>
              <h3>Sprzedaż</h3>
              <For each={book()?.asks?.slice(0, 5)} fallback={<p>Brak danych.</p>}>
                {(level) => (
                  <div class="book-row ask">
                    <span>{f(level.price, 10)}</span>
                    <span>{f(level.quantity, 6)}</span>
                  </div>
                )}
              </For>
            </div>
          </div>
          <Show when={live() && spot().bookAt}>
            <p class="spot-mode-note">{spot().bookStale ? "Nieaktualny odczyt: " : "Ostatni odczyt: "}<time datetime={new Date(spot().bookAt!).toISOString()}>{new Date(spot().bookAt!).toLocaleTimeString("pl-PL")}</time></p>
          </Show>
        </section>
  );
}
