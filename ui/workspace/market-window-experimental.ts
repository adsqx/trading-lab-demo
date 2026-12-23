import { batch, createSignal, onCleanup, onMount } from "solid-js";
import { createSolidStore } from "@adsq/solid-signal-store";
import { workspaceScrollOwner, workspaceVisibleBounds } from "./scroll-owner";
import { MeasuredMarketRows } from "./market-window-measured";

import { rowWindow, visibleIndexes, windowThreshold } from "./market-window";

/** Window rows against the actual scroll owner: document on desktop, workspace on phones. */
export function createExperimentalMarketWindow(count: () => number) {
  let list!: HTMLUListElement;
  let panel!: HTMLElement;
  const phone = matchMedia("(max-width:620px)");
  const [desktop, setDesktop] = createSignal(!phone.matches);
  const [geometry, publishGeometry] = createSignal(0);
  let large: MeasuredMarketRows | undefined;
  let frame = 0;
  let focusRequest = 0;
  let geometryKey = "";
  let cachedOrigin = NaN;
  let cachedViewport = 0;
  let rowSizes: ResizeObserver | undefined;
  let renderedRows: MutationObserver | undefined;
  let following = new Set<Element>();
  const state = createSolidStore({ start: 0, end: 24, pinned: -1, pitch: 71, gap: 0 }, "market-window");
  const s = state.store, draft = s.$draft;
  const windowed = () => count() > windowThreshold;
  const measured = () => desktop() && count() > 240;
  const indexes = () => visibleIndexes(count(), s.start(), s.end(), s.pinned());
  const bounds = () => workspaceVisibleBounds(panel, phone.matches);
  const viewport = () => { const {top, bottom}=bounds(); return Math.max(0, bottom - top); };
  const offset = () => bounds().top - list.getBoundingClientRect().top;

  function range(start: number, end: number) {
    if (start !== s.start() || end !== s.end()) batch(() => {
      draft.start = start;
      draft.end = end;
    });
  }

  function updateMeasured() {
    frame = 0;
    if (!large || !measured()) return;
    if (!Number.isFinite(cachedOrigin)) {
      cachedOrigin = list.getBoundingClientRect().top + window.scrollY;
      cachedViewport = window.innerHeight;
    }
    const rel = window.scrollY - cachedOrigin;
    const start = s.start(), end = s.end();
    if (large.covers(start, end, rel, cachedViewport)) return;
    const [first, last] = large.window(rel, cachedViewport);
    range(first, last);
  }

  function update() {
    if (!windowed()) return;
    if (measured()) {
      if (!frame) frame = requestAnimationFrame(updateMeasured);
      return;
    }
    const { start, end } = rowWindow(count(), offset(), viewport(), s.pitch());
    if (start !== s.start() || end !== s.end()) {
      draft.start = start;
      draft.end = end;
    }
  }

  function currentRows() {
    const next = new Set<Element>(list.querySelectorAll(".public-market-row"));
    for (const row of following) if (!next.has(row)) rowSizes?.unobserve(row);
    for (const row of next) if (!following.has(row)) rowSizes?.observe(row);
    following = next;
  }

  function disconnectRows() {
    rowSizes?.disconnect();
    renderedRows?.disconnect();
    rowSizes = undefined;
    renderedRows = undefined;
    following.clear();
  }

  function observeRows() {
    if (rowSizes) return;
    rowSizes = new ResizeObserver(entries => {
      if (!large || !measured()) return;
      const changes: Array<[number,number]> = [];
      for (const entry of entries) {
        if (!following.has(entry.target) || !entry.target.isConnected) continue;
        const index = Number(entry.target.getAttribute("aria-posinset")) - 1;
        const height = entry.borderBoxSize?.[0]?.blockSize ?? entry.target.getBoundingClientRect().height;
        if (height > 0) changes.push([index, height]);
      }
      if (!changes.length) return;
      const rel = offset();
      const correction = large.resize(changes, rel);
      if (correction === null) return;
      publishGeometry(value => value + 1);
      const owner = document.scrollingElement;
      if (owner && Math.abs(correction) > .25) owner.scrollTop += correction;
      update();
    });
    renderedRows = new MutationObserver(currentRows);
    renderedRows.observe(list, { childList: true });
    currentRows();
  }

  function measure(reset = false) {
    const css = getComputedStyle(list);
    const gap = parseFloat(css.rowGap) || 0;
    const pitch = (parseFloat(css.getPropertyValue("--directory-row")) || 71) + gap;
    draft.gap = gap;
    draft.pitch = pitch;
    if (!measured()) {
      if (large) {
        disconnectRows();
        large = undefined;
        geometryKey = "";
      }
      update();
      return;
    }
    cachedOrigin = NaN;
    const key = [count(), pitch, gap, list.clientWidth, css.fontFamily, css.fontSize].join(":");
    if (reset || key !== geometryKey) {
      geometryKey = key;
      large = new MeasuredMarketRows(count(), pitch, gap);
      publishGeometry(value => value + 1);
      if (rowSizes) {
        // A visible row can retain its old physical height across a filter,
        // font or width change without causing a ResizeObserver notification.
        rowSizes.disconnect();
        following.clear();
        currentRows();
      }
    }
    observeRows();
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
    const remeasure = () => measure();
    const fontChange = () => { if (measured()) measure(true); };
    const size = new ResizeObserver(remeasure);
    size.observe(list);
    size.observe(panel);
    size.observe(list.parentElement!);
    const layout = new MutationObserver(remeasure);
    layout.observe(list.closest(".shell")!, {attributes: true, attributeFilter: ["data-ui-layout", "data-mobile-cards", "data-layout-surface"]});
    let scroller: HTMLElement | Window;
    const bindScroller = () => {
      scroller?.removeEventListener("scroll", update);
      setDesktop(!phone.matches);
      scroller = workspaceScrollOwner(panel, phone.matches);
      scroller.addEventListener("scroll", update, {passive: true});
      measure();
    };
    phone.addEventListener("change", bindScroller);
    window.addEventListener("resize", remeasure);
    document.fonts?.addEventListener("loadingdone", fontChange);
    bindScroller();
    onCleanup(() => {
      list.removeEventListener("restore-row", restore);
      size.disconnect();
      layout.disconnect();
      window.removeEventListener("resize", remeasure);
      document.fonts?.removeEventListener("loadingdone", fontChange);
      disconnectRows();
      if (frame) cancelAnimationFrame(frame);
      focusRequest++;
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
    if (large && measured()) {
      // Render a window containing the destination before moving focus. The
      // currently focused row stays pinned until the next link takes focus.
      // This also handles two key events before the pending scroll frame.
      const request = ++focusRequest;
      const visibleHeight = viewport();
      const near = large.offset(next) - Math.max(0, visibleHeight - s.pitch()) / 2;
      const [start, end] = large.window(near, visibleHeight);
      range(start, end);
      const focusLink = () => {
        if (request !== focusRequest || !list.isConnected) return true;
        const link = list.querySelector<HTMLAnchorElement>('[aria-posinset="' + (next + 1) + '"] a');
        if (!link) return false;
        link.focus({preventScroll: true});
        link.scrollIntoView({block: "center", behavior: "instant"});
        return true;
      };
      if (!focusLink()) queueMicrotask(focusLink);
      return;
    }
    draft.pinned = next;
    const link = list.querySelector<HTMLAnchorElement>('[aria-posinset="' + (next + 1) + '"] a');
    link?.focus({preventScroll: true});
    link?.scrollIntoView({block: "center", behavior: "instant"});
  }

  return {
    indexes, windowed, measured, navigate,
    ref: (node: HTMLUListElement) => { list = node; },
    pin: (index: number) => { draft.pinned = index; },
    unpin: (index: number) => { if (s.pinned() === index) draft.pinned = -1; },
    reset() {
      focusRequest++;
      draft.start = 0;
      draft.end = 24;
      draft.pinned = -1;
      measure(true);
    },
    height: () => {
      if (!windowed()) return undefined;
      if (measured()) { geometry(); if (large) return large.total + "px"; }
      return count() * s.pitch() - s.gap() + "px";
    },
    top: (index: number) => {
      if (!windowed()) return undefined;
      if (measured()) { geometry(); if (large) return large.offset(index) + "px"; }
      return index * s.pitch() + "px";
    },
  };
}
