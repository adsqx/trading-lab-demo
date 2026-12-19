import { onCleanup, onMount } from "solid-js";
import { isEdgeLayout, layoutForViewport, useLayoutVariant, type LayoutVariant } from "../layout-variant";
import { createHeaderMotion } from "../mobile-header-motion";
import type { WorkspaceModel } from "./model";
import { workspaceScrollOwner } from "./scroll-owner";

export function createWorkspaceLayout(model: WorkspaceModel) {
  const variant = useLayoutVariant();
  const mode = () => layoutForViewport(variant.value(), model.s.phone());
  const motion = createHeaderMotion(model.setCompact);
  let panel: HTMLDivElement | undefined;
  let viewport: HTMLDivElement | undefined;
  let header: HTMLElement | undefined;

  function select(value: LayoutVariant) {
    if (model.s.phone() && (isEdgeLayout(value) || isEdgeLayout(variant.value()))) motion.snap(false);
    variant.select(value);
  }

  function onScroll() {
    if (!viewport || isEdgeLayout(mode()) || !model.s.phone() || model.sheet()) return;
    if (viewport.scrollTop >= 12 && !motion.desired()) void motion.animate(true, header, panel);
    else if (viewport.scrollTop <= 2 && motion.desired()) void motion.animate(false, header, panel);
  }

  onMount(() => {
    const media = matchMedia("(max-width:620px)");
    const restoration = history.scrollRestoration;
    history.scrollRestoration = "manual";
    const sync = () => {
      model.setPhone(media.matches);
      motion.snap(false);
    };
    sync();
    media.addEventListener("change", sync);
    onCleanup(() => {
      media.removeEventListener("change", sync);
      motion.clear();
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
    if (model.s.phone() && !isEdgeLayout(mode())) motion.snap(saved.compact);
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
    motion.snap(false);
    if (viewport) workspaceScrollOwner(viewport, model.s.phone()).scrollTo({ top: 0, behavior: "instant" });
  }
  return {
    variant,
    mode,
    select,
    onScroll,
    reset,
    remember,
    restore,
    panelRef(element: HTMLDivElement) {
      panel = element;
    },
    scrollRef(element: HTMLDivElement) {
      viewport = element;
    },
    headerRef(element: HTMLElement) {
      header = element;
    },
  };
}

export type WorkspaceLayout = ReturnType<typeof createWorkspaceLayout>;
