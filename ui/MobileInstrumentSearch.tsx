import { onCleanup, onMount } from "solid-js";
import { createSolidStore } from "@adsq/solid-signal-store";
import { Button, IconButton } from "./controls";
import { InstrumentLookup, type InstrumentLookupProps } from "./InstrumentLookup";
import { HeaderIcon } from "./workspace-account";
import "./mobile-instrument-search.css";

const panelId = "mobile-instrument-search";

/** One mobile entry point. The native modal isolates focus and background while
 * the shared lookup still owns all query/ranking and instrument navigation. */
export function MobileInstrumentSearch(props: { lookup: InstrumentLookupProps }) {
  const box = createSolidStore({ open: false }, "mobile-fullscreen-instrument-search");
  const state = box.store;
  let trigger!: HTMLButtonElement;
  let dialog!: HTMLDialogElement;
  const viewport = typeof matchMedia==="function" ? matchMedia("(max-width:620px)") : null;

  function open() {
    if (dialog.open) return;
    dialog.showModal();
    state.$draft.open = true;
    dialog.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
  }
  function close(restoreFocus: boolean) {
    if (!dialog.open) return;
    dialog.close();
    state.$draft.open = false;
    dialog.querySelector("form")?.reset();
    if (restoreFocus && trigger.isConnected) trigger.focus({ preventScroll: true });
  }
  const routeChanged = () => close(false);
  const resized = () => { if (!viewport?.matches) close(false); };
  onMount(() => {
    window.addEventListener("popstate", routeChanged);
    viewport?.addEventListener("change", resized);
  });
  onCleanup(() => {
    window.removeEventListener("popstate", routeChanged);
    viewport?.removeEventListener("change", resized);
    close(false);
    box.destroy();
  });

  return <>
    <Button ref={element => { trigger = element; }} type="button" class="mobile-search-trigger" aria-label="Wyszukaj instrument"
      aria-haspopup="dialog" aria-expanded={state.open()} aria-controls={panelId} onClick={open}>
      <HeaderIcon name="search"/>
    </Button>
    <dialog ref={dialog} id={panelId} class="mobile-search-screen" aria-label="Wyszukiwanie instrumentów"
      onCancel={event => { event.preventDefault(); close(true); }}>
      <InstrumentLookup catalog={props.lookup.catalog} idPrefix="mobile-instrument" screen onEscape={() => close(true)}
        back={<IconButton type="button" class="mobile-search-back" aria-label="Wróć z wyszukiwania" onClick={() => close(true)}>
          <HeaderIcon name="back"/>
        </IconButton>}
        navigate={path => { close(false); props.lookup.navigate(path); }}
        searchAll={value => { close(false); props.lookup.searchAll(value); }}/>
    </dialog>
  </>;
}
