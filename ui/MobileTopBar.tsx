import { onCleanup, onMount, type JSX } from "solid-js";
import { createSolidStore } from "@adsq/solid-signal-store";
import { Button, IconButton } from "./controls";
import { NavIcon } from "./NavIcon";
import { InstrumentLookup, type InstrumentLookupProps } from "./InstrumentLookup";
import { AccountBadge, HeaderIcon, NotificationButton, type AccountSummary } from "./workspace-account";

export type MobileTopBarProps = {
  onSearch: () => void;
  onTheme: () => void;
  theme: "dark" | "light";
  class?: string;
  layoutControl?: JSX.Element;
  ref?: (element: HTMLElement) => void;
  lookup?: InstrumentLookupProps;
  account?: AccountSummary;
  onNotifications?: () => void;
};
export function MobileTopBar(props: MobileTopBarProps) {
  let header!: HTMLElement;
  let trigger!: HTMLButtonElement;
  const box = createSolidStore({ search: false }, "mobile-header-search");
  const state = box.store;
  const collapse = (restore: boolean) => {
    if (!state.search()) return;
    state.$draft.search = false;
    if (restore) trigger?.focus({ preventScroll: true });
  };
  const onBack = () => collapse(false);
  const viewport = typeof matchMedia==="function" ? matchMedia("(max-width:620px)") : null;
  const onResize = () => { if (!viewport?.matches) collapse(false); };
  onMount(() => {
    window.addEventListener("popstate", onBack);
    viewport?.addEventListener("change", onResize);
  });
  onCleanup(() => {
    window.removeEventListener("popstate", onBack);
    viewport?.removeEventListener("change", onResize);
    box.destroy();
  });
  const start = () => {
    if (!props.lookup) { props.onSearch(); return; }
    state.$draft.search = true;
    header.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
  };
  return <header ref={element => { header = element; props.ref?.(element); }}
    class={props.class ? "mobile-topbar " + props.class : "mobile-topbar"}
    data-account-topbar={props.lookup ? "" : undefined} data-search-expanded={state.search() || undefined}>
    {props.account && <div class="mobile-account-slot" hidden={state.search()}><AccountBadge summary={props.account}/></div>}
    <Button ref={element => { trigger = element; }} type="button" class="mobile-search-trigger" aria-label="Wyszukaj instrument"
      aria-expanded={props.lookup ? state.search() : undefined} aria-controls={props.lookup ? "mobile-instrument-search" : undefined}
      hidden={state.search()} onClick={start}>
      <HeaderIcon name="search"/><span>Wyszukaj instrument</span>
    </Button>
    {props.lookup && <div class="mobile-search-dock" id="mobile-instrument-search" hidden={!state.search()}>
      <IconButton type="button" class="mobile-search-back" aria-label="Zamknij wyszukiwanie" onClick={() => collapse(true)}>
        <HeaderIcon name="back"/>
      </IconButton>
      <InstrumentLookup catalog={props.lookup.catalog} idPrefix="mobile-instrument"
        mobile onEscape={() => collapse(true)}
        navigate={path => { collapse(false); props.lookup?.navigate(path); }}
        searchAll={value => { collapse(false); props.lookup?.searchAll(value); }}/>
    </div>}
    {props.layoutControl}
    {props.onNotifications && <NotificationButton onOpen={() => props.onNotifications?.()}/>}
    <IconButton type="button" class="mobile-theme" aria-label="Przełącz motyw" onClick={() => props.onTheme()}>
      <NavIcon name={props.theme === "dark" ? "sun" : "moon"}/>
    </IconButton>
  </header>;
}
