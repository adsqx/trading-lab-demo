import type { JSX } from "solid-js";
import { Button, IconButton } from "./controls";
import { NavIcon } from "./NavIcon";
import type { InstrumentLookupProps } from "./InstrumentLookup";
import { MobileInstrumentSearch } from "./MobileInstrumentSearch";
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
  return <header ref={element => props.ref?.(element)} class={props.class ? "mobile-topbar " + props.class : "mobile-topbar"}
    data-account-topbar={props.lookup ? "" : undefined}>
    {props.account && <div class="mobile-account-slot"><AccountBadge summary={props.account}/></div>}
    {props.lookup ? <MobileInstrumentSearch lookup={props.lookup}/> :
      <Button type="button" class="mobile-search-trigger" aria-label="Wyszukaj instrument" onClick={props.onSearch}>
        <HeaderIcon name="search"/><span>Wyszukaj instrument</span>
      </Button>}
    {props.layoutControl}
    {props.onNotifications && <NotificationButton onOpen={() => props.onNotifications?.()}/>}
    <IconButton type="button" class="mobile-theme" aria-label="Przełącz motyw" onClick={props.onTheme}>
      <NavIcon name={props.theme === "dark" ? "sun" : "moon"}/>
    </IconButton>
  </header>;
}
