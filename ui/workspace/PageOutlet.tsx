import { lazy, Show } from "solid-js";
import { AnalyticsContext, AnalyticsWidgets, type AnalyticsWorkspace } from "../AnalyticsPage";
import { DiagnosticsPanel } from "../DiagnosticsPanel";
import { MarketPulse } from "../MarketPulse";
import { marketPath } from "../market-route";
import { MarketDirectory, MarketPanel, MarketDepth } from "./MarketViews";
import type { WorkspaceRouter } from "../routing/router";
import type { WorkspaceModel } from "./model";

const DemoChat = lazy(() => import("../DemoChat"));
const PaperPanel = lazy(() => import("../paper/PaperPanel"));

export function contextKindFor(model: WorkspaceModel) {
  const route = model.s.route.kind();
  if (route === "analytics") return "analytics";
  return (route === "home" || route === "instrument") &&
    (model.s.dataSource() !== "spot" || model.spotSupported()) ? "market" : "none";
}

export function ContextOutlet(props: { model: WorkspaceModel; analytics: AnalyticsWorkspace }) {
  const kind = () => contextKindFor(props.model);
  return <>
    <Show when={kind() === "analytics"}><AnalyticsContext model={props.analytics} /></Show>
    <Show when={kind() === "market"}><MarketDepth model={props.model} /></Show>
  </>;
}

export function PageOutlet(props: {
  model: WorkspaceModel;
  router: WorkspaceRouter;
  analytics: AnalyticsWorkspace;
}) {
  const { model, router } = props;
  const { s, symbol, market } = model;
  const { href, open } = router;
  const isTerminal = () => s.route.kind() === "home" || s.route.kind() === "instrument";

  return (
    <>
      <Show when={s.route.kind() === "home"}>
        <MarketPulse
          symbols={model.symbols}
          favorites={model.popular}
          href={href}
          sampleFavorites
          selected={symbol()}
          book={{
            bid: market().bids?.[0]?.price,
            ask: market().asks?.[0]?.price,
            mark: market().markPrice,
            funding: market().fundingRate,
          }}
          open={open}
        />
      </Show>
      <Show when={s.route.kind() === "markets"}>
        <MarketDirectory model={model} router={router} />
      </Show>
      <Show when={isTerminal()}>
        <MarketPanel model={model} router={router} />
      </Show>
      <Show when={s.visitedChat()}>
        <div hidden={s.route.kind() !== "chat"}><DemoChat /></div>
      </Show>
      <Show when={s.route.kind() === "orders"}>
        <PaperPanel />
      </Show>
      <Show when={s.route.kind() === "analytics"}>
        <AnalyticsWidgets
          model={props.analytics}
          theme={s.theme()}
          instrumentHref={(symbol) => href(marketPath(symbol))}
          open={(event, symbol) => open(event, marketPath(symbol))}
        />
      </Show>
      <Show when={s.route.kind() !== "analytics"}>
        <DiagnosticsPanel readMarket={model.spotDiagnostics} />
      </Show>
    </>
  );
}
