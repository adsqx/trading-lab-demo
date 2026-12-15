import { For, Show } from "solid-js";
import { MarketChart } from "../ChartControls";
import { MarketTools, MarketMore, MarketListing } from "../MarketListing";
import { catalog, quotes, traces } from "../simulator";
import { marketPath } from "../market-route";
import { format as f, tone } from "../model";
import type { WorkspaceRouter } from "../routing/router";
import type { WorkspaceModel } from "./model";

export function MarketDirectory(props: {
  model: WorkspaceModel;
  router: WorkspaceRouter;
  expanded: boolean;
}) {
  const { s, matches, search, showMore } = props.model;
  const { href, open } = props.router;
  return (
    <section
      class={props.expanded ? "markets-directory-panel workspace-route-flow" : undefined}
      aria-label="Rynki w symulatorze"
    >
      <div class="markets-menu markets-full public-market-list">
        <MarketTools
          id="public-market-search"
          query={s.search()}
          count={matches().length}
          total={catalog.length}
          onQuery={search}
        />
        <ul class="markets-list" aria-label="Instrumenty w symulatorze">
          <For each={matches().slice(0, s.limit())}>
            {(item) => (
              <li class="public-market-row">
                <a
                  class="directory-link"
                  href={href(marketPath(item.symbol))}
                  onClick={(e) => open(e, marketPath(item.symbol))}
                >
                  <MarketListing
                    item={item}
                    quote={quotes.get(item.symbol)}
                    samples={traces.get(item.symbol)}
                  />
                </a>
              </li>
            )}
          </For>
        </ul>
        <Show when={!matches().length}>
          <p role="status" class="markets-note">
            Nie znaleziono pasujących instrumentów.
          </p>
        </Show>
        <Show when={matches().length > s.limit()}>
          <MarketMore showMore={showMore} />
        </Show>
      </div>
    </section>
  );
}

export function MarketPanel(props: { model: WorkspaceModel }) {
  const { s, market, symbol, selected, sheet, setInterval } = props.model;
  return (
    <>
      <section class="card graph public-demo-graph" aria-label="Wykres rynku">
        <header class="card-head">
          <b>{symbol()}</b>
          <span role="status">Cena: symulacja</span>
        </header>
        <div class="price">
          <strong>{f(market().lastPrice, 10)}</strong>
          <small>{selected()?.quoteAsset}</small>
          <span class={tone(market().priceChangePercent)}>
            {market().priceChangePercent == null ? "—" : f(market().priceChangePercent) + "%"}
          </span>
          <small class="mobile-quote-state" role="status">
            symulacja
          </small>
        </div>
        <MarketChart
          symbol={symbol()}
          interval={s.interval()}
          onInterval={setInterval}
          tall={sheet()}
          theme={s.theme()}
        />
        <div class="market-strip">
          <span>
            24H MAX <b>{f(market().highPrice)}</b>
          </span>
          <span>
            24H MIN <b>{f(market().lowPrice)}</b>
          </span>
          <span>
            OBRÓT 24H <b>{f(market().quoteVolume, 0)}</b>
          </span>
        </div>
      </section>
      <section class="card public-depth">
        <header class="card-head">
          <b>Arkusz zleceń</b>
          <span>Top 5 · symulacja</span>
        </header>
        <div class="public-depth-grid">
          <div>
            <h3>Kupno</h3>
            <For each={market().bids?.slice(0, 5)} fallback={<p>Brak danych.</p>}>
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
            <For each={market().asks?.slice(0, 5)} fallback={<p>Brak danych.</p>}>
              {(level) => (
                <div class="book-row ask">
                  <span>{f(level.price, 10)}</span>
                  <span>{f(level.quantity, 6)}</span>
                </div>
              )}
            </For>
          </div>
        </div>
      </section>
    </>
  );
}
