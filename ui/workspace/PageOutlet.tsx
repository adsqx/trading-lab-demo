import { lazy, Show } from "solid-js";
import { AnalyticsContext, AnalyticsWidgets, type AnalyticsWorkspace } from "../AnalyticsPage";
import { DiagnosticsPanel } from "../DiagnosticsPanel";
import { MarketPulse } from "../MarketPulse";
import { DashboardAccount } from "../workspace-account";
import type { PaperWorkspaceAccount } from "../paper/workspace-account";
import { DashboardInsights, type Insight } from "../dashboard-insights";
import { WorkflowFan } from "../workflow-fan";
import { DashboardDiscovery } from "../dashboard-discovery";
import { format as f } from "../model";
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

export function ContextOutlet(props: { model: WorkspaceModel; analytics: AnalyticsWorkspace; account: PaperWorkspaceAccount }) {
  const kind = () => contextKindFor(props.model);
  return <>
    <Show when={kind() === "analytics"}><AnalyticsContext model={props.analytics} account={props.account} /></Show>
    <Show when={kind() === "market"}><MarketDepth model={props.model} /></Show>
  </>;
}

export function PageOutlet(props: {
  model: WorkspaceModel;
  router: WorkspaceRouter;
  analytics: AnalyticsWorkspace;
  account: PaperWorkspaceAccount;
}) {
  const { model, router } = props;
  const { s, symbol, market } = model;
  const { href, open } = router;
  const isTerminal = () => s.route.kind() === "home" || s.route.kind() === "instrument";
  const quote = () => s.dataSource() === "spot" ? model.spot().ticker : market();
  const source = () => s.dataSource() === "spot" ? "Binance Spot · tylko odczyt" : "Symulacja rynku";
  const insights: readonly Insight[] = [
    {label:"Cena ostatnia",value:()=>f(quote()?.lastPrice),detail:()=>symbol()+" · "+source(),href:"/rynki",motif:"orbit"},
    {label:"Zmiana 24 h",value:()=>quote()?.priceChangePercent==null?"—":f(quote()?.priceChangePercent)+"%",detail:source,href:"/analityka",motif:"wave"},
    {label:"Obserwowane rynki",value:()=>model.popular.length,detail:()=>"Skróty do instrumentów",href:"/rynki",motif:"grid"},
    {label:"Portfel testowy",value:()=>"Zlecenia",detail:()=>"Wirtualne środki, bez giełdy",href:"/zlecenia",motif:"rings"},
  ];

  return (
    <>
      <Show when={s.route.kind() === "home"}>
        <DashboardAccount summary={props.account.summary} href={href} open={open}/>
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
        <DashboardInsights cards={insights} href={href} open={open}/>
      </Show>
      <Show when={s.route.kind() === "markets"}>
        <MarketDirectory model={model} router={router} />
      </Show>
      <Show when={isTerminal()}>
        <MarketPanel model={model} router={router} />
      </Show>
      <Show when={s.route.kind() === "home"}>
        <WorkflowFan href={href} open={open}/>
        <DashboardDiscovery symbols={model.symbols} href={href} open={open}/>
      </Show>
      <Show when={s.visitedChat()}>
        <div hidden={s.route.kind() !== "chat"}><DemoChat /></div>
      </Show>
      <Show when={s.route.kind() === "orders"}>
        <PaperPanel account={props.account} />
      </Show>
      <Show when={s.route.kind() === "analytics"}>
        <AnalyticsWidgets
          model={props.analytics}
          account={props.account} ordersHref={href("/zlecenia")} openOrders={event=>open(event,"/zlecenia")}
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
