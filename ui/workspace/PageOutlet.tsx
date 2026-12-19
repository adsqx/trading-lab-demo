import { lazy, Show } from "solid-js";
import { AnalyticsPage } from "../AnalyticsPage";
import { ActionLink } from "../controls";
import { DiagnosticsPanel } from "../DiagnosticsPanel";
import { HomeHero } from "../HomeHero";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import { MarketPulse } from "../MarketPulse";
import { marketPath, workspacePaths } from "../market-route";
import { formatContract } from "../market-catalog";
import { MarketDirectory, MarketPanel } from "./MarketViews";
import { AnalyticsSidebar } from "./Navigation";
import type { createWorkspaceRail } from "../workspace-rail";
import type { WorkspaceRouter } from "../routing/router";
import type { WorkspaceModel } from "./model";
import type { WorkspaceLayout } from "./layout";

const DemoChat = lazy(() => import("../DemoChat"));
const PaperPanel = lazy(() => import("../paper/PaperPanel"));

export function PageOutlet(props: {
  model: WorkspaceModel;
  router: WorkspaceRouter;
  layout: WorkspaceLayout;
  leftRail: ReturnType<typeof createWorkspaceRail>;
}) {
  const { model, router } = props;
  const { s, symbol, selected, sheet, market } = model;
  const { variant } = props.layout;
  const { href, open } = router;
  const homeIntro = () => (
    <WorkspacePageHeader
      class="account-hero public-hero"
      id="trading-home-title"
      eyebrow="OBSERWACJA RYNKU · TYLKO ODCZYT"
      title="Przegląd rynku"
      description="Puls rynku jest symulacją. Poniżej możesz przełączyć notowania wybranego instrumentu na Binance Spot."
    >
      <ActionLink
        class="public-action"
        href={href(workspacePaths.markets)}
        onClick={(e) => open(e, workspacePaths.markets)}
      >
        Przeglądaj rynki
      </ActionLink>
    </WorkspacePageHeader>
  );
  const instrumentHeader = () => (
    <WorkspacePageHeader
      id="instrument-page-title"
      class="workspace-route-intro"
      title={symbol()}
      eyebrow={s.dataSource() === "spot" ? "BINANCE SPOT" : "SYMULACJA RYNKU"}
      description={s.dataSource() === "spot" ? "Rynek kasowy · tylko odczyt" : (selected() ? formatContract(selected()!.contractType) : "Instrument") + " · tylko odczyt"}
    >
      <ActionLink
        class="instrument-back-link"
        href={href(workspacePaths.markets)}
        onClick={(e) => open(e, workspacePaths.markets)}
      >
        Wszystkie rynki
      </ActionLink>
    </WorkspacePageHeader>
  );
  const desktopInstrumentHeader = () => variant.expanded() && !s.phone() && s.route.kind() === "instrument";

  return (
    <>
      <Show when={variant.expanded() && s.route.kind() === "home"}>
        <HomeHero>{homeIntro()}</HomeHero>
      </Show>
      <Show when={desktopInstrumentHeader()}>
        <HomeHero>{instrumentHeader()}</HomeHero>
      </Show>
      <Show when={s.route.kind() !== "analytics"}>
        <main
          class="content public-demo-content"
          classList={{
            "workspace-route-flow":
              s.route.kind() === "chat" ||
              s.route.kind() === "orders" ||
              (s.route.kind() === "markets" && !variant.expanded()),
          }}
        >
          <Show when={s.route.kind() === "home"}>
            <Show when={!variant.expanded()}>{homeIntro()}</Show>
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
            <MarketDirectory model={model} router={router} expanded={variant.expanded()} />
          </Show>
          <Show when={s.route.kind() === "instrument" && !sheet() && !desktopInstrumentHeader()}>
            {instrumentHeader()}
          </Show>
          <Show when={s.route.kind() === "home" || s.route.kind() === "instrument"}>
            <MarketPanel model={model} router={router} />
          </Show>
          <Show when={s.route.kind() === "chat"}>
            <DemoChat />
          </Show>
          <Show when={s.route.kind() === "orders"}>
            <PaperPanel />
          </Show>
          <DiagnosticsPanel readMarket={model.spotDiagnostics} />
        </main>
      </Show>
      <Show when={s.route.kind() === "analytics"}>
        <AnalyticsPage
          symbols={model.symbols}
          theme={s.theme()}
          sidebar={<AnalyticsSidebar model={model} router={router} leftRail={props.leftRail} />}
          instrumentHref={(symbol) => href(marketPath(symbol))}
          open={(event, symbol) => open(event, marketPath(symbol))}
        />
      </Show>
    </>
  );
}
