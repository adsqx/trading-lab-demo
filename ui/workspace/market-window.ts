import { onCleanup, onMount } from "solid-js";
import { createSolidStore } from "@adsq/solid-signal-store";
import { workspaceScrollOwner, workspaceVisibleBounds } from "./scroll-owner";

// Keep a single 60-pair quote market native. 96 rows already exceeded
// one 60 Hz frame in the directory benchmark.
export const windowThreshold = 64;
const overscan = 7;

export function rowWindow(count: number, offset: number, height: number, pitch: number) {
  if (count <= windowThreshold) return { start: 0, end: count };
  const page = Math.max(1, Math.ceil(height / pitch));
  const first = Math.max(0, Math.min(count - page, Math.floor(offset / pitch)));
  return { start: Math.max(0, first - overscan), end: Math.min(count, first + page + overscan + 1) };
}

export function visibleIndexes(count: number, start: number, end: number, pinned: number) {
  if (count <= windowThreshold) return Array.from({length: count}, (_, i) => i);
  const indexes = Array.from({length: Math.max(0, Math.min(count, end) - start)}, (_, i) => start + i);
  // A keyboard user's active link must survive a wheel/trackpad jump.
  if (pinned >= 0 && pinned < start && pinned < count) indexes.unshift(pinned);
  if (pinned >= end && pinned < count) indexes.push(pinned);
  return indexes;
}

/** Window rows against the actual scroll owner: document on desktop, workspace on phones. */
export function createMarketWindow(count: () => number) {
  let list!: HTMLUListElement;
  let panel!: HTMLElement;
  const phone = matchMedia("(max-width:620px)");
  const state = createSolidStore({ start: 0, end: 24, pinned: -1, pitch: 71, gap: 0 }, "market-window");
  const s = state.store, draft = s.$draft;
  const windowed = () => count() > windowThreshold;
  const indexes = () => visibleIndexes(count(), s.start(), s.end(), s.pinned());
  const bounds = () => workspaceVisibleBounds(panel, phone.matches);
  const viewport = () => { const {top, bottom}=bounds(); return Math.max(0, bottom - top); };
  const offset = () => bounds().top - list.getBoundingClientRect().top;

  function update() {
    if (!windowed()) return;
    const { start, end } = rowWindow(count(), offset(), viewport(), s.pitch());
    if (start !== s.start() || end !== s.end()) {
      draft.start = start;
      draft.end = end;
    }
  }

  function measure() {
    const css = getComputedStyle(list);
    const gap = parseFloat(css.rowGap) || 0;
    draft.gap = gap;
    draft.pitch = parseFloat(css.getPropertyValue("--directory-row")) + gap;
    update();
  }

  onMount(() => {
    panel = list.closest<HTMLElement>(".workspace-scroll")!;
    const restore = (event: Event) => {
      const index = (event as CustomEvent<number>).detail;
      measure();
      draft.pinned = index;
      queueMicrotask(() => {
        const link = list.querySelector<HTMLAnchorElement>('[aria-posinset="' + (index + 1) + '"] a');
        if (!link) return;
        link.focus({preventScroll: true});
        const rect = link.getBoundingClientRect();
        const {top, bottom} = bounds();
        if (rect.top < top || rect.bottom > bottom) {
          link.scrollIntoView({block: "center", behavior: "instant"});
        }
      });
    };
    list.addEventListener("restore-row", restore);
    const size = new ResizeObserver(measure);
    size.observe(list);
    size.observe(panel);
    size.observe(list.parentElement!);
    const layout = new MutationObserver(measure);
    layout.observe(list.closest(".shell")!, {attributes: true, attributeFilter: ["data-ui-layout", "data-mobile-cards", "data-layout-surface"]});
    let scroller: HTMLElement | Window;
    const bindScroller = () => {
      scroller?.removeEventListener("scroll", update);
      scroller = workspaceScrollOwner(panel, phone.matches);
      scroller.addEventListener("scroll", update, {passive: true});
      measure();
    };
    phone.addEventListener("change", bindScroller);
    window.addEventListener("resize", measure);
    bindScroller();
    onCleanup(() => {
      list.removeEventListener("restore-row", restore);
      size.disconnect();
      layout.disconnect();
      window.removeEventListener("resize", measure);
      phone.removeEventListener("change", bindScroller);
      scroller.removeEventListener("scroll", update);
      state.destroy();
    });
  });

  function navigate(event: KeyboardEvent, index: number) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const page = Math.max(1, Math.floor((viewport() - 150) / s.pitch()));
    const keys: Record<string, number> = {
      Home: 0, End: count() - 1, ArrowDown: index + 1, ArrowUp: index - 1,
      PageDown: index + page, PageUp: index - page,
    };
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(count() - 1, keys[event.key]));
    draft.pinned = next;
    const link = list.querySelector<HTMLAnchorElement>('[aria-posinset="' + (next + 1) + '"] a');
    link?.focus({preventScroll: true});
    link?.scrollIntoView({block: "center", behavior: "instant"});
  }

  return {
    indexes, windowed, navigate,
    ref: (node: HTMLUListElement) => { list = node; },
    pin: (index: number) => { draft.pinned = index; },
    unpin: (index: number) => { if (s.pinned() === index) draft.pinned = -1; },
    reset() {
      draft.start = 0;
      draft.end = 24;
      draft.pinned = -1;
      measure();
    },
    height: () => windowed() ? count() * s.pitch() - s.gap() + "px" : undefined,
    top: (index: number) => windowed() ? index * s.pitch() + "px" : undefined,
  };
}
