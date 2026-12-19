import { onMount, onCleanup } from "solid-js";
import { createPaperWorkspaceAccount } from "./paper/workspace-account";
import { WorkspaceNotifications, createWorkspaceNotifications } from "./workspace-account";
import { AppShell } from "./AppShell";
import { rememberInstrumentView } from "./dashboard-discovery";
import { fixedWorkspaceLayout, fixedWorkspaceLink } from "./fixed-workspace";
import { createAnalyticsWorkspace } from "./AnalyticsPage";
import { createWorkspaceRail } from "./workspace-rail";
import { workspaceHeadingFor } from "./workspace-heading-copy";
import { createWorkspaceRouter } from "./routing/router";
import { createWorkspaceModel } from "./workspace/model";
import { createWorkspaceLayout } from "./workspace/layout";
import { MobileNavigation, WorkspaceHeader, WorkspaceSidebar } from "./workspace/Navigation";
import { ContextOutlet, PageOutlet, contextKindFor } from "./workspace/PageOutlet";

export function PublicDemo() {
  const account = createPaperWorkspaceAccount();
  const notifications = createWorkspaceNotifications();
  const model = createWorkspaceModel();
  const { s, sheet } = model;
  const layout = createWorkspaceLayout(model);
  const leftRail = createWorkspaceRail();
  const analytics = createAnalyticsWorkspace(() => s.route.kind() === "analytics", model.symbols);
  const router = createWorkspaceRouter({
    listed: model.listed,
    link: fixedWorkspaceLink,
    syncLayout: () => {},
    commit(route) {
      if (s.route.kind() === "markets" && route.kind === "instrument") layout.remember(route.symbol);
      model.setRoute(route);
      if(route.kind==="instrument")rememberInstrumentView(route.symbol);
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
  const context = () => contextKindFor(model);
  onMount(() => onCleanup(router.mount()));

  return (
    <AppShell
      class="public-demo"
      workspaceHeading={workspaceHeadingFor(model, router)}
      leftRail={leftRail.width()}
      uiLayout={fixedWorkspaceLayout}
      fullWidth
      theme={s.theme()}
      route={s.route.kind()}
      compactHeader={s.compact()}
      phone={s.phone()}
      panelRef={layout.panelRef}
      scrollRef={layout.scrollRef}
      onScroll={layout.onScroll}
      header={<WorkspaceHeader model={model} router={router} mobileHeaderRef={layout.headerRef}
        account={account.summary} onNotifications={notifications.open} />}
      left={<WorkspaceSidebar model={model} router={router} leftRail={leftRail} />}
      context={<ContextOutlet model={model} analytics={analytics} account={account} />}
      contextLabel={context() === "analytics" ? "Kontekst analityki" : "Kontekst rynku"}
      hasContext={context() !== "none"}
      mobileContext={context() !== "none"}
      navigation={<MobileNavigation model={model} router={router} />}
      sheet={{
        active: sheet(),
        class: "instrument-sheet",
        height: "near-full",
        radius: "large",
        onDismiss: router.close,
        footer: (
          <footer class="market-sheet-trade public-sheet-note">{s.dataSource() === "spot" ? "Binance Spot · tylko odczyt" : "Symulacja · bez składania zleceń"}</footer>
        ),
      }}
    >
      <WorkspaceNotifications open={notifications.visible()} dismiss={notifications.close} summary={account.summary}/>
      <PageOutlet model={model} router={router} analytics={analytics} account={account} />
    </AppShell>
  );
}
