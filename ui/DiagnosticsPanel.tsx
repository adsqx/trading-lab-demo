import { Show, onCleanup, onMount } from "solid-js";
import { createSolidStore } from "@adsq/solid-signal-store";
import {
  CHART_DIAGNOSTICS_EVENT, DIAGNOSTICS_TOGGLE_EVENT, FrameSampler, MarketSampler, demoDiagnostics, metricNumber, readMarketSafely,
  type ChartDiagnostic, type FrameDiagnostic, type MarketDiagnostic, type MarketDiagnosticsReader, type MarketDiagnosticSample,
} from "./diagnostics";
import "./diagnostics.css";

const emptyFrame: FrameDiagnostic = { sampleCount: 0 };
const absent = "—";
const numberFormat = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 2 });
const sourceLabel: Record<MarketDiagnostic["source"], string> = {
  demo: "Symulacja",
  live: "Strumień na żywo",
  rest: "Odczyt okresowy (REST)",
  fallback: "Dane na żywo niedostępne",
};
const statusLabel: Record<string, string> = {
  idle: "Nieaktywne", connecting: "Łączenie…", live: "Połączono", ready: "Połączono", online: "Połączono",
  streaming: "Strumień działa", retrying: "Ponawianie…", reconnecting: "Ponawianie…",
  polling: "Odczyt okresowy", rest: "Odczyt okresowy", stale: "Odczyt nieaktualny",
  disconnected: "Rozłączono", paused: "Wstrzymano", error: "Błąd źródła",
  unavailable: "Brak źródła", unsupported: "Brak obsługi", fallback: "Tryb awaryjny",
};
const chartLabel: Record<ChartDiagnostic["mode"], string> = {
  starting: "Uruchamianie…", worker: "Worker", recovering: "Odzyskiwanie…",
  fallback: "Główny wątek", disposed: "Brak aktywnego wykresu",
};

function n(value: unknown, unit = "") {
  const valid = metricNumber(value);
  return valid === undefined ? absent : numberFormat.format(valid) + unit;
}

function receiptAge(ms: unknown) {
  const value = metricNumber(ms);
  if (value === undefined) return absent;
  return value >= 60_000 ? n(value / 60_000, " min") : n(value / 1000, " s");
}

function Metric(props: { label: string; value: string; keyName: string }) {
  return <div class="tl-diagnostics-metric">
    <dt>{props.label}</dt>
    <dd data-diagnostic={props.keyName}>{props.value}</dd>
  </div>;
}

function ActiveDiagnostics(props: { readMarket: MarketDiagnosticsReader }) {
  const controller = createSolidStore<{
    frames: FrameDiagnostic;
    market: MarketDiagnosticSample;
    chart: ChartDiagnostic | undefined;
    hidden: boolean;
  }>({
    frames: emptyFrame,
    market: readMarketSafely(props.readMarket),
    chart: undefined,
    hidden: false,
  }, "trading-lab-diagnostics");
  const { store } = controller;

  const frameSampler = new FrameSampler();
  const marketSampler = new MarketSampler();
  let chart: ChartDiagnostic | undefined;
  let request: number | undefined;
  let interval: number | undefined;
  let sampling = false;

  onMount(() => {
    function frame(at: number) {
      frameSampler.frame(at);
      request = requestAnimationFrame(frame);
    }
    function sample() {
      const canvas = document.querySelector<HTMLElement>("canvas.worker-chart[data-renderer]");
      const renderer = canvas?.dataset.renderer;
      const fallback: ChartDiagnostic | undefined =
        renderer === "worker" ? { mode: "worker" } : renderer === "main" ? { mode: "fallback" } : undefined;
      controller.batch(() => {
        const draft = store.$draft;
        draft.frames = frameSampler.take();
        draft.market = marketSampler.take(readMarketSafely(props.readMarket), performance.now(), Date.now());
        // Recovery can briefly remove the old canvas; retain that explicit transition.
        draft.chart = canvas ? chart ?? fallback : chart?.mode === "recovering" ? chart : undefined;
      });
    }
    function receive(event: Event) {
      const detail = (event as CustomEvent<ChartDiagnostic>).detail;
      if (!detail || !Object.hasOwn(chartLabel, detail.mode)) return;
      if (detail.mode === "disposed") { chart = undefined; return; }
      const sameGeneration = chart && chart.generation === detail.generation && chart.mode === detail.mode;
      chart = sameGeneration ? { ...chart, ...detail } : detail;
    }
    function stop() {
      if (request !== undefined) cancelAnimationFrame(request);
      if (interval !== undefined) clearInterval(interval);
      request = interval = undefined;
      frameSampler.reset();
      marketSampler.reset();
      chart = undefined;
      if (sampling) {
        sampling = false;
        window.dispatchEvent(new CustomEvent(DIAGNOSTICS_TOGGLE_EVENT, { detail: { active: false } }));
      }
    }
    function visibility() {
      stop();
      store.$draft.hidden = document.hidden;
      if (document.hidden) {
        store.$draft.frames = emptyFrame;
        return;
      }
      sampling = true;
      window.dispatchEvent(new CustomEvent(DIAGNOSTICS_TOGGLE_EVENT, { detail: { active: true } }));
      sample();
      if (typeof requestAnimationFrame === "function") request = requestAnimationFrame(frame);
      interval = window.setInterval(sample, 1000);
    }
    window.addEventListener(CHART_DIAGNOSTICS_EVENT, receive);
    document.addEventListener("visibilitychange", visibility);
    visibility();
    onCleanup(() => {
      stop();
      window.removeEventListener(CHART_DIAGNOSTICS_EVENT, receive);
      document.removeEventListener("visibilitychange", visibility);
    });
  });
  onCleanup(() => controller.destroy());

  const market = () => store.market();
  const frames = () => store.frames();
  const chartMode = () => store.chart()?.mode;
  return <section class="tl-diagnostics-body" aria-label="Pomiary Trading Lab" data-diagnostics-active={store.hidden() ? undefined : ""}>
    <p class="tl-diagnostics-source">
      <strong data-diagnostic="source">{sourceLabel[market().source]}</strong>
      <Show when={market().status && Object.hasOwn(statusLabel, market().status!)}>
        <span> · {statusLabel[market().status!]}</span>
      </Show>
      <Show when={store.hidden()}><span> · Pomiary wstrzymane w tle</span></Show>
    </p>
    <dl class="tl-diagnostics-grid">
      <Metric label="FPS przeglądarki (rAF)" value={n(frames().fps)} keyName="fps" />
      <Metric label="Odstęp między klatkami (p95)" value={n(frames().frameP95Ms, " ms")} keyName="frame-p95" />
      <Metric label="Ostatnie rysowanie Canvas" value={n(store.chart()?.drawMs, " ms")} keyName="chart-draw" />
      <Metric label="Tryb wykresu" value={chartMode() ? chartLabel[chartMode()!] : "Brak aktywnego wykresu"} keyName="chart-mode" />
      <Metric label="Zdarzenia ze źródła" value={n(market().eventRate, "/s")} keyName="event-rate" />
      <Metric label="Od ostatniego odbioru" value={receiptAge(market().receiptAgeMs)} keyName="receipt-age" />
      <Metric label="Opóźnienie wg zegarów" value={n(market().providerToReceiveMs, " ms")} keyName="provider-lag" />
      <Metric label="Ponowne połączenia" value={n(market().reconnects)} keyName="reconnects" />
      <Metric label="Błędy źródła" value={n(market().errors)} keyName="feed-errors" />
      <Metric label="Restarty Workera" value={n(store.chart()?.restarts)} keyName="chart-restarts" />
      <Metric label="Błędy wykresu" value={n(store.chart()?.failures)} keyName="chart-errors" />
      <Show when={metricNumber(market().queueDepth) !== undefined}>
        <Metric label="Kolejka źródła" value={n(market().queueDepth)} keyName="feed-queue" />
      </Show>
      <Show when={metricNumber(market().droppedEvents) !== undefined}>
        <Metric label="Odrzucone zdarzenia źródła" value={n(market().droppedEvents)} keyName="feed-dropped" />
      </Show>
      <Show when={metricNumber(store.chart()?.queueDepth) !== undefined}>
        <Metric label="Kolejka wejścia wykresu" value={n(store.chart()?.queueDepth)} keyName="chart-queue" />
      </Show>
      <Show when={metricNumber(store.chart()?.droppedInputs) !== undefined}>
        <Metric label="Odrzucone wejścia wykresu" value={n(store.chart()?.droppedInputs)} keyName="chart-dropped" />
      </Show>
    </dl>
    <p class="tl-diagnostics-note">
      Pomiar lokalny. FPS opisuje rytm klatek przeglądarki; czas Canvas mierzy pracę rysowania w kodzie,
      nie wyświetlenie na ekranie. Opóźnienie jest orientacyjne, bo zależy od zegarów źródła i urządzenia.
      „—” oznacza brak pomiaru.
    </p>
  </section>;
}

/** Native disclosure: keyboard-accessible and no observers, timers or events when closed. */
export function DiagnosticsPanel(props: { readMarket?: MarketDiagnosticsReader }) {
  const controller = createSolidStore({ open: false }, "trading-lab-diagnostics-toggle");
  onCleanup(() => controller.destroy());
  return <details class="tl-diagnostics" onToggle={(event) => {
    controller.store.$draft.open = event.currentTarget.open;
  }}>
    <summary class="tl-diagnostics-summary">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
        stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M3 12h4l3-6 4 12 3-6h4"/>
      </svg>
      Diagnostyka
    </summary>
    <Show when={controller.store.open()}>
      <ActiveDiagnostics readMarket={props.readMarket ?? demoDiagnostics} />
    </Show>
  </details>;
}
