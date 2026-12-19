import { For, Show, onCleanup } from "solid-js";
import { createSolidStore } from "@adsq/solid-signal-store";
import { ActionLink, IconButton } from "./controls";
import { SurfaceDialog } from "./BottomSheet";

export type AccountSummary = {
  source: string;
  balance: string | null;
  loading?: boolean;
  stale?: boolean;
  active: { value: string; note: string };
  pending: { value: string; note: string };
  history: { value: string; note: string };
  notices: readonly { label: string; text: string }[];
};

export function AccountBadge(props: { summary: AccountSummary }) {
  return <div class="workspace-account-badge" role="group" title={props.summary.source}
    aria-label={props.summary.source + " · " + (props.summary.balance ?? "saldo niedostępne")}>
    <span>Saldo Demo</span>
    <strong>{props.summary.balance ?? (props.summary.loading ? "Sprawdzam…" : "Niedostępne")}</strong>
    <Show when={props.summary.balance && props.summary.stale}><small>Ostatni odczyt</small></Show>
  </div>;
}

export function HeaderIcon(props: { name: "search" | "bell" | "back" }) {
  const shape = { search: "M20 20l-4.5-4.5M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z",
    bell: "M10 20a2 2 0 0 0 4 0M18 8a6 6 0 0 0-12 0c0 5-2 6-2 8h16c0-2-2-3-2-8Z",
    back: "m14 5-7 7 7 7M7 12h13" } as const;
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d={shape[props.name]}/></svg>;
}

export function NotificationButton(props: { onOpen: () => void }) {
  return <IconButton type="button" class="workspace-notifications-trigger"
    aria-label="Powiadomienia" aria-haspopup="dialog" title="Powiadomienia" onClick={props.onOpen}><HeaderIcon name="bell"/></IconButton>;
}

export function createWorkspaceNotifications() {
  const state = createSolidStore({ open: false }, "workspace-notifications");
  onCleanup(() => state.destroy());
  return {
    open: () => { state.store.$draft.open = true; },
    close: () => { state.store.$draft.open = false; },
    visible: state.store.open,
  };
}

export function WorkspaceNotifications(props: { open: boolean; dismiss: () => void; summary: AccountSummary }) {
  return <SurfaceDialog open={props.open} title="Powiadomienia" labelledBy="workspace-notifications-title"
    class="workspace-notifications-dialog" onDismiss={props.dismiss}>
    <p class="workspace-notifications-caption">Komunikaty z bieżącej sesji Trading Lab.</p>
    <For each={props.summary.notices} fallback={<p class="workspace-notification-empty">Nie ma nowych powiadomień.</p>}>
      {notice => <div class="workspace-notification"><strong>{notice.label}</strong><p>{notice.text}</p></div>}
    </For>
  </SurfaceDialog>;
}
export function DashboardAccount(props: {
  summary: AccountSummary; href: (path: string) => string; open: (event: MouseEvent, path: string) => void;
}) {
  const sections = [
    { label: "Zlecenia cykliczne", icon: "M5 10a7 7 0 0 1 12-4l2 2m0-4v4h-4m4 6a7 7 0 0 1-12 4l-2-2m0 4v-4h4",
      read: () => ({ value: "Niedostępne", note: "Tryb Demo nie obsługuje zleceń cyklicznych." }) },
    { label: "Aktywne zlecenia", icon: "M6 4h12v16H6zm3 5h6m-6 4h6m-6 4h4", read: () => props.summary.active },
    { label: "Oczekujące transakcje", icon: "M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM12 8v4l3 2", read: () => props.summary.pending },
    { label: "Historia transakcji", icon: "M4 5v5h5m-5 0a8 8 0 1 1 2 8m6-10v5l3 2", read: () => props.summary.history },
  ];
  return <section class="dashboard-account" aria-labelledby="dashboard-account-title">
    <header class="dashboard-account-heading">
      <div><span>{props.summary.source}</span><h2 id="dashboard-account-title">Portfel i aktywność</h2></div>
      <ActionLink class="dashboard-account-link" aria-label="Otwórz stronę Zlecenia" href={props.href("/zlecenia")} onClick={event => props.open(event, "/zlecenia")}>
        Zlecenia <span aria-hidden="true">→</span>
      </ActionLink>
    </header>
    <dl class="dashboard-account-grid">
      <For each={sections}>{section => <div class="dashboard-account-tile">
        <dt><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
          stroke-linecap="round" stroke-linejoin="round"><path d={section.icon}/></svg>{section.label}</dt>
        <dd><strong>{section.read().value}</strong><small>{section.read().note}</small></dd>
      </div>}</For>
    </dl>
  </section>;
}
