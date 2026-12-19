import { ActionSurface, Button, IconButton, SearchField } from "./controls";
import { For, Show, onCleanup, onMount, type JSX } from "solid-js";
import { createSolidStore } from "@adsq/solid-signal-store";
import { catalogQuery, lastQuery } from "./market-queries";
import type { Instrument } from "./market-catalog";
import { marketPath } from "./market-route";

export type InstrumentLookupProps = {
  catalog:Instrument[];
  navigate:(path:string)=>void;
  searchAll:(query:string)=>void;
  idPrefix?:string;
  screen?:boolean;
  back?:JSX.Element;
  onEscape?:()=>void;
};

/** A local, read-only instrument lookup; typing never contacts the exchange. */
export function InstrumentLookup(props:InstrumentLookupProps){
  let form!:HTMLFormElement, input!:HTMLInputElement;
  // Named stores replace prior owners; the mobile and desktop instances must not share a name.
  const box=createSolidStore({open:false,lookupText:"",index:0},(props.idPrefix??"instrument")+"-lookup");
  const s=box.store;
  const d=s.$draft;
  const lookup=lastQuery((rows:Instrument[])=>lastQuery(catalogQuery(rows).suggest));
  const results=()=>lookup(props.catalog)(s.lookupText());
  const id=(part:string)=>(props.idPrefix??"instrument")+"-"+part;
  const expanded=()=>props.screen||s.open();
  const dismiss=()=>{d.open=false;d.index=0;};
  const go=(item?:Instrument)=>{
    const query=s.lookupText().trim();
    dismiss();d.lookupText="";input.blur();
    if(item)props.navigate(marketPath(item.symbol));else props.searchAll(query);
  };
  const shortcut=(event:KeyboardEvent)=>{
    if(props.screen||!event.ctrlKey&&!event.metaKey||event.key.toLowerCase()!=="k"||!form.getClientRects().length)return;
    event.preventDefault();input.focus();input.select();d.open=true;
  };
  onMount(()=>{if(!props.screen)window.addEventListener("keydown",shortcut);});
  onCleanup(()=>{window.removeEventListener("keydown",shortcut);box.destroy();});
  const field=()=> <>
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg>
    <SearchField ref={element=>{input=element;}} aria-label="Wyszukaj instrument" type="search" role="combobox" autocomplete="off" spellcheck={false}
      aria-expanded={expanded()} aria-autocomplete="list" aria-controls={id("suggestions")}
      aria-activedescendant={expanded()&&results()[s.index()]?id("option-"+s.index()):undefined}
      placeholder="Wyszukaj instrument" maxLength={70} value={s.lookupText()}
      onFocus={()=>d.open=true} onClick={()=>d.open=true}
      onInput={e=>{d.index=0;d.lookupText=e.currentTarget.value;d.open=true;}}
      onKeyDown={e=>{
        if(e.key==="Escape"){if(!props.onEscape){e.preventDefault();dismiss();input.blur();}return;}
        if(e.key!=="ArrowDown"&&e.key!=="ArrowUp")return;
        e.preventDefault();const count=results().length;
        if(!expanded()){d.open=true;return;}
        if(count)d.index=(s.index()+(e.key==="ArrowDown"?1:-1)+count)%count;
      }}/>
    <Show when={s.lookupText()}>
      <IconButton type="button" class="lookup-clear" aria-label="Wyczyść wyszukiwanie"
        onMouseDown={event=>event.preventDefault()}
        onClick={()=>{d.lookupText="";d.index=0;d.open=true;input.focus();}}>
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M5 5l10 10M15 5 5 15"/></svg>
      </IconButton>
    </Show>
    <Show when={!props.screen&&!s.open()&&!s.lookupText()}><kbd>Ctrl K</kbd></Show>
  </>;
  return <form class={props.screen?"instrument-lookup mobile-search-form":"instrument-lookup"}
    role="search" aria-label={props.screen?"Wyszukiwanie mobilne":"Wyszukiwanie instrumentów"} ref={form}
    onKeyDown={e=>{if(e.key==="Escape"&&props.onEscape){e.preventDefault();e.stopPropagation();props.onEscape();}}}
    onFocusOut={e=>{if(!props.screen&&!form.contains(e.relatedTarget as Node|null))dismiss();}}
    onReset={e=>{e.preventDefault();dismiss();d.lookupText="";}}
    onSubmit={e=>{e.preventDefault();go(results()[s.index()]);}}>
    {props.screen ? <div class="mobile-search-head">{props.back}<div class="mobile-search-pill">{field()}</div></div> : field()}
    <Show when={expanded()}>
      <div class="lookup-popover" onMouseDown={e=>e.preventDefault()}>
        <span class="lookup-caption">{s.lookupText().trim()?"Wyniki wyszukiwania":"Instrumenty"}</span>
        <div id={id("suggestions")} role="listbox" aria-label="Instrumenty">
          <For each={results()} fallback={<p>Brak pasujących instrumentów</p>}>{(item,index)=>
            <ActionSurface type="button" role="option" id={id("option-"+index())} tabindex="-1"
              aria-selected={index()===s.index()} onClick={()=>go(item)}>
              <b>{item.symbol}</b><span>{item.baseAsset} / {item.quoteAsset}</span>
            </ActionSurface>
          }</For>
        </div>
        <Button type="button" class="lookup-all" onClick={()=>go()}>Pokaż na liście rynków</Button>
      </div>
    </Show>
  </form>;
}
