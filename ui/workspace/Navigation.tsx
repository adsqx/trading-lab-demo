import { For, Show } from "solid-js";
import { IconButton } from "../controls";
import { createWorkspaceRail, WorkspaceRailHead, RailSymbol, RailMore } from "../workspace-rail";
import { NavIcon } from "../NavIcon";
import { InstrumentLookup } from "../InstrumentLookup";
import { Wordmark } from "../Wordmark";
import { MobileTopBarTransform } from "../MobileTopBarTransform";
import { DesktopLayoutPicker, LayoutWidthButton, MobileLayoutPicker } from "../LayoutVariantButton";
import { layoutForViewport } from "../layout-variant";
import { catalog } from "../simulator";
import { marketPath, workspacePaths, type MarketRoute } from "../market-route";
import type { WorkspaceRouter } from "../routing/router";
import type { WorkspaceModel } from "./model";
import type { WorkspaceLayout } from "./layout";
type NavigationProps = { model: WorkspaceModel; router: WorkspaceRouter };
const destinations = [
  { kind: "home", label: "Panel" },
  { kind: "markets", label: "Rynki" },
  { kind: "chat", label: "Czat" },
  { kind: "orders", label: "Zlecenia" },
  { kind: "analytics", label: "Analityka" },
] as const;
function active(route: MarketRoute["kind"], item: keyof typeof workspacePaths) {
  return (route === "instrument" ? "markets" : route) === item;
}
export function AnalyticsSidebar(
  props: NavigationProps & { leftRail: ReturnType<typeof createWorkspaceRail> },
) {
  const {
    leftRail,
    model: { s, popular },
    router: { href, open },
  } = props;
  return (
    <aside class="sidebar workspace-left-rail public-analytics-sidebar" aria-label="Lewy panel Trading Lab">
      <WorkspaceRailHead width={leftRail.width()} select={leftRail.save} />
      <nav aria-label="Nawigacja przestrzeni">
        <For each={destinations}>
          {(item) => (
            <a
              class="nav"
              classList={{ active: active(s.route.kind(), item.kind) }}
              href={href(workspacePaths[item.kind])}
              aria-current={active(s.route.kind(), item.kind) ? "page" : undefined}
              aria-label={item.label}
              title={item.label}
              onClick={(e) => open(e, workspacePaths[item.kind])}
            >
              <NavIcon name={item.kind} />
              <span class="workspace-rail-label">{item.label}</span>
            </a>
          )}
        </For>
      </nav>
      <Show when={leftRail.width() !== "icons"}>
        <div class="workspace-rail-shortcuts">
          <div class="nav-caption">POPULARNE RYNKI</div>
          <For each={popular}>
            {(symbol) => (
              <a
                title={symbol}
                aria-label={symbol}
                href={href(marketPath(symbol))}
                onClick={(e) => open(e, marketPath(symbol))}
              >
                <RailSymbol symbol={symbol} />
              </a>
            )}
          </For>
          <a
            class="workspace-watch-more"
            href={href(workspacePaths.markets)}
            onClick={(e) => open(e, workspacePaths.markets)}
          >
            <RailMore />
            Cały katalog w Rynkach
          </a>
        </div>
      </Show>
    </aside>
  );
}
export function Navigation(props: NavigationProps & { mobile?: boolean }) {
  const {
    model: { s },
    router: { href, open },
  } = props;
  const mobile = props.mobile;
  return (
    <nav
      class={"lab-nav " + (mobile ? "phone-nav" : "top-quick-nav")}
      aria-label={mobile ? "Nawigacja mobilna" : "Nawigacja"}
    >
      <For each={destinations}>
        {(item) => (
          <a
            href={href(workspacePaths[item.kind])}
            aria-current={active(s.route.kind(), item.kind) ? "page" : undefined}
            onClick={(e) => open(e, workspacePaths[item.kind])}
          >
            <NavIcon name={item.kind} />
            {item.label}
          </a>
        )}
      </For>
    </nav>
  );
}
export function WorkspaceHeader(props: NavigationProps & { layout: WorkspaceLayout }) {
  const { model, router, layout } = props;
  const { s } = model;
  const { href, open, navigate } = router;
  const { variant, select: selectLayout } = layout;
  const layoutControl = () => <MobileLayoutPicker value={variant.value()} onSelect={selectLayout} />;
  const showSearch = (query?: string) => {
    if (query !== undefined) model.search(query);
    navigate(workspacePaths.markets);
    requestAnimationFrame(() => document.getElementById("public-market-search")?.focus());
  };
  return (
    <>
      <header class="topbar public-demo-top">
        <a
          class="brand"
          aria-label="Trading Lab, strona główna"
          href={href(workspacePaths.home)}
          onClick={(e) => open(e, workspacePaths.home)}
        >
          <Wordmark />
        </a>
        <Navigation model={model} router={router} />
        <InstrumentLookup catalog={catalog} navigate={navigate} searchAll={showSearch} />
        <p>{s.dataSource() === "spot" && (s.route.kind() === "home" || s.route.kind() === "instrument") ? "KATALOG: SYMULACJA" : "DANE SYNTETYCZNE"}</p>
        <div class="top-actions public-top-actions">
          <DesktopLayoutPicker value={layoutForViewport(variant.value(), false)} onSelect={selectLayout} />
          <LayoutWidthButton fullWidth={variant.fullWidth()} onToggle={variant.toggleWidth} />
          <IconButton type="button" aria-label="Przełącz motyw" onClick={model.toggleTheme}>
            <NavIcon name={s.theme() === "dark" ? "sun" : "moon"} />
          </IconButton>
        </div>
      </header>
      <MobileTopBarTransform
        layoutControl={layoutControl()}
        ref={layout.headerRef}
        theme={s.theme()}
        onTheme={model.toggleTheme}
        onSearch={() => showSearch()}
      />
    </>
  );
}
