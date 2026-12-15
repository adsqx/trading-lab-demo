import { Button, IconButton } from "./controls";
import { NavIcon } from "./NavIcon";
import type { JSX } from "solid-js";

export type MobileTopBarProps={onSearch:()=>void;onTheme:()=>void;theme:"dark"|"light";class?:string;layoutControl?:JSX.Element;ref?:(element:HTMLElement)=>void};
export function MobileTopBar(props:MobileTopBarProps) {
 return <header ref={element=>props.ref?.(element)} class={props.class?"mobile-topbar "+props.class:"mobile-topbar"}>
  <Button type="button" class="mobile-search-trigger" aria-label="Wyszukaj instrument" onClick={()=>props.onSearch()}>
   <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg>
   <span>Wyszukaj instrument</span>
  </Button>
  {props.layoutControl}
  <IconButton type="button" class="mobile-theme" aria-label="Przełącz motyw" onClick={()=>props.onTheme()}><NavIcon name={props.theme==="dark"?"sun":"moon"}/></IconButton>
 </header>;
}
