import { onCleanup, onMount } from "solid-js";
import { headerCompactAt, observeDocumentHeader } from "../fixed-workspace";
import type { WorkspaceModel } from "./model";
import { workspaceScrollOwner } from "./scroll-owner";

export function createWorkspaceLayout(model: WorkspaceModel) {
  let viewport: HTMLDivElement | undefined;
  observeDocumentHeader(model.s.phone, model.s.compact, model.setCompact);
  function onScroll() {
    if (!viewport || !model.s.phone() || model.sheet()) return;
    const compact = headerCompactAt(viewport.scrollTop, model.s.compact());
    if (compact !== model.s.compact()) model.setCompact(compact);
  }

  onMount(() => {
    const media = matchMedia("(max-width:620px)");
    const restoration = history.scrollRestoration;
    history.scrollRestoration = "manual";
    const sync = () => {
      model.setPhone(media.matches);
      model.setCompact(false);
    };
    sync();
    media.addEventListener("change", sync);
    onCleanup(() => {
      media.removeEventListener("change", sync);
      history.scrollRestoration = restoration;
    });
  });

  let bookmark: { symbol: string; top: number; compact: boolean; query: string } | undefined;

  function remember(symbol: string) {
    const link = viewport?.querySelector<HTMLAnchorElement>('.directory-link[href^="/rynki/' + CSS.escape(symbol) + '"]');
    bookmark = link && viewport ? {
      symbol, top: model.s.phone() ? viewport.scrollTop : window.scrollY,
      compact: model.s.compact(), query: model.s.search(),
    } : undefined;
  }

  function restore() {
    const saved = bookmark;
    bookmark = undefined;
    if (!saved || !viewport || saved.query !== model.s.search()) return false;
    const panel = viewport;
    model.setCompact(saved.compact);
    const list = panel.querySelector<HTMLElement>(".markets-list");
    const index = model.matches().findIndex(item => item.symbol === saved.symbol);
    if (!list || index < 0) return false;
    // A remounted virtual list may not have its full height until layout.
    requestAnimationFrame(() => {
      if (!list.isConnected) return;
      workspaceScrollOwner(panel, model.s.phone()).scrollTo({ top: saved.top, behavior: "instant" });
      list.dispatchEvent(new CustomEvent("restore-row", {detail: index}));
    });
    return true;
  }

  function reset() {
    model.setCompact(false);
    if (viewport) workspaceScrollOwner(viewport, model.s.phone()).scrollTo({ top: 0, behavior: "instant" });
  }
  return {
    onScroll,
    reset,
    remember,
    restore,
    scrollRef(element: HTMLDivElement) {
      viewport = element;
    },
  };
}

export type WorkspaceLayout = ReturnType<typeof createWorkspaceLayout>;
