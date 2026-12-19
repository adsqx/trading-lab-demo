import { onMount, onCleanup } from "solid-js";
import { IconButton } from "./controls";
import { AppShell } from "./AppShell";
import { createWorkspaceRail } from "./workspace-rail";
import { workspaceHeadingFor } from "./workspace-heading-copy";
import { createWorkspaceRouter } from "./routing/router";
import { createWorkspaceModel } from "./workspace/model";
import { createWorkspaceLayout } from "./workspace/layout";
import { Navigation, WorkspaceHeader } from "./workspace/Navigation";
import { PageOutlet } from "./workspace/PageOutlet";

export function PublicDemo() {
  const model = createWorkspaceModel();
  const { s, symbol, sheet } = model;
  const layout = createWorkspaceLayout(model);
  const { variant } = layout;
  const leftRail = createWorkspaceRail();
  const router = createWorkspaceRouter({
    listed: model.listed,
    link: variant.link,
    syncLayout: variant.sync,
    commit(route) {
      if (s.route.kind() === "markets" && route.kind === "instrument") layout.remember(route.symbol);
      model.setRoute(route);
      layout.reset();
    },
    setTitle(value) {
      document.title = value;
    },
    focus(id) {
      if (id === "market-directory-title" && layout.restore()) return;
      document.getElementById(id)?.focus({ preventScroll: true });
    },
    sheet,
  });
  onMount(() => onCleanup(router.mount()));

  return (
    <AppShell
      class="public-demo"
      workspaceHeading={workspaceHeadingFor(s.route.kind(), variant.expanded())}
      leftRail={s.route.kind() === "analytics" ? leftRail.width() : undefined}
      uiLayout={layout.mode()}
      fullWidth={variant.fullWidth()}
      theme={s.theme()}
      route={s.route.kind()}
      compactHeader={s.compact()}
      phone={s.phone()}
      panelRef={layout.panelRef}
      onScroll={layout.onScroll}
      header={<WorkspaceHeader model={model} router={router} layout={layout} />}
      navigation={<Navigation model={model} router={router} mobile />}
      sheet={{
        active: sheet(),
        class: "instrument-sheet",
        labelledBy: "market-sheet-title",
        height: "near-full",
        radius: "large",
        onDismiss: router.close,
        header: (
          <header class="market-sheet-head">
            <div class="market-sheet-grip" aria-hidden="true" />
            <div class="market-sheet-heading">
              <span class="market-sheet-token" aria-hidden="true">
                {symbol()[0]}
              </span>
              <div>
                <h1 id="market-sheet-title" tabindex="-1">
                  {symbol()}
                </h1>
                <p>{s.dataSource() === "spot" ? "Binance Spot · tylko odczyt" : "Symulacja · tylko odczyt"}</p>
              </div>
            </div>
            <IconButton
              type="button"
              class="market-sheet-close"
              aria-label="Zamknij panel instrumentu"
              onClick={router.close}
            >
              ×
            </IconButton>
          </header>
        ),
        footer: (
          <footer class="market-sheet-trade public-sheet-note">{s.dataSource() === "spot" ? "Binance Spot · tylko odczyt" : "Symulacja · bez składania zleceń"}</footer>
        ),
      }}
    >
      <PageOutlet model={model} router={router} layout={layout} leftRail={leftRail} />
    </AppShell>
  );
}
