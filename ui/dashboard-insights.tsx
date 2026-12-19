import { For, type JSX } from "solid-js";

export type Insight = {
  label: string;
  value: () => JSX.Element;
  detail: () => JSX.Element;
  motif: "orbit" | "grid" | "wave" | "rings";
  href: string;
};

/** The browser owns drag, momentum, focus scrolling and snap. No scroll listeners. */
export function DashboardInsights(props: {
  cards: readonly Insight[];
  href: (path: string) => string;
  open: (event: MouseEvent, path: string) => void;
}) {
  return <section class="dashboard-insights" aria-labelledby="insights-title">
    <div class="insights-head">
      <h2 id="insights-title">Rynek w skrócie</h2>
      <span>Przesuń po więcej</span>
    </div>
    <ul class="insights-track" tabindex="0" aria-label="Skróty i dane rynkowe">
      <For each={props.cards}>{(card, index) =>
        <li class="insight" data-motif={card.motif}>
          <a href={props.href(card.href)} onClick={event => props.open(event, card.href)}>
            <span class="insight-cap"><span>{String(index() + 1).padStart(2, "0")}</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M5 19 19 5m-8 0h8v8"/>
              </svg>
            </span>
            <span class="insight-label">{card.label}</span>
            <strong>{card.value()}</strong>
            <span class="insight-detail">{card.detail()}</span>
          </a>
        </li>
      }</For>
    </ul>
  </section>;
}
