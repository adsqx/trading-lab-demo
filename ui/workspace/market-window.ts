import { batch, createEffect, createSignal, onCleanup, onMount, type Accessor } from "solid-js";
import { NativeWindow } from "solid-variable-scroll-lab/native-window";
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
export function createMarketWindow(count: () => number, autoUniform = false) {
  let list!: HTMLUListElement;
  let panel!: HTMLElement;
  const phone = matchMedia("(max-width:620px)");
  const state = createSolidStore({ start: 0, end: 24, pinned: -1, pitch: 71, gap: 0 }, "market-window");
  const s = state.store, draft = s.$draft;
  const windowed = () => count() > windowThreshold;
  const indexes = () => visibleIndexes(count(), s.start(), s.end(), s.pinned());
  const [epoch, bump] = createSignal(0);
  let geom:NativeWindow | undefined, rowSizes:ResizeObserver | undefined;
  let geomKey="";
  const mounted=new Map<HTMLElement,Accessor<number>>();
  const bounds = () => workspaceVisibleBounds(panel, phone.matches);
  const viewport = () => { const {top, bottom}=bounds(); return Math.max(0, bottom - top); };
  const offset = () => bounds().top - list.getBoundingClientRect().top;

  function update() {
    if (!windowed()) return;
    const n=count(), {top,bottom}=bounds(), rel=top-list.getBoundingClientRect().top;
    const h=Math.max(0,bottom-top);
    if(!geom || geom.length!==n) return;
    const y=Math.max(0,rel), visible=Math.max(0,Math.min(h,rel+h));
    const a=s.start(),b=s.end();
    // Keep the incumbent fixed-pitch window when observations prove that a
    // large directory is uniform. The index flips out of its zero-buffer
    // state on the first observed nonuniform pitch, preserving the anchor.
    if(autoUniform && n>240 && geom.uniform){
      const {start,end}=rowWindow(n,rel,h,s.pitch());
      if(start!==a||end!==b)batch(()=>{draft.start=start;draft.end=end;});
      return;
    }
    if(a<b && b<=n && (a===0||geom.offset(a+1)<=y) &&
       (b===n||geom.offset(b-1)>=Math.min(geom.total,y+visible)))return;
    const [start,end]=geom.range(y,visible,Math.max(1,Math.ceil(h/s.pitch()))+8);
    if(start!==a||end!==b)batch(()=>{draft.start=start;draft.end=end;});
  }

  function measure(reset=false) {
    const css = getComputedStyle(list);
    const gap = parseFloat(css.rowGap) || 0;
    const pitch=(parseFloat(css.getPropertyValue("--directory-row"))||64)+gap;
    const key=[count(),pitch,list.clientWidth,css.fontSize,css.fontFamily].join(":");
    if(reset || key!==geomKey){
      geomKey=key;geom=new NativeWindow(count(),pitch);
      bump(v=>v+1);
      rowSizes?.disconnect();
      if(windowed())for(const row of mounted.keys())rowSizes?.observe(row);
    }
    batch(()=>{draft.gap=gap;draft.pitch=pitch;});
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
    rowSizes=new ResizeObserver(entries=>{
      if(!geom||!windowed())return;
      // No synchronous geometry reads for the normal uniform-size case.
      const changes:Array<[number,number]>=[];
      for(const entry of entries){
        const index=mounted.get(entry.target as HTMLElement)?.();
        const h=entry.borderBoxSize?.[0]?.blockSize??entry.target.getBoundingClientRect().height;
        if(index!==undefined && h>0 && Math.abs(geom.height(index)-h-s.gap())>.25)changes.push([index,h+s.gap()]);
      }
      if(!changes.length)return;
      const rel=offset(),anchor=geom.at(rel),before=geom.offset(anchor);
      for(const [i,h] of changes)geom.set(i,h);
      const correction=geom.offset(anchor)-before;bump(v=>v+1);
      if(rel>0&&Math.abs(correction)>.25){const owner=phone.matches?panel:document.scrollingElement;if(owner)owner.scrollTop+=correction;}
      update();
    });
    const resized=()=>measure();
    const fontChange=()=>measure(true);
    document.fonts?.addEventListener("loadingdone",fontChange);
    const size = new ResizeObserver(resized);
    size.observe(list);
    size.observe(panel);
    size.observe(list.parentElement!);
    const layout = new MutationObserver(resized);
    layout.observe(list.closest(".shell")!, {attributes: true, attributeFilter: ["data-ui-layout", "data-mobile-cards", "data-layout-surface"]});
    let scroller: HTMLElement | Window;
    const bindScroller = () => {
      scroller?.removeEventListener("scroll", update);
      scroller = workspaceScrollOwner(panel, phone.matches);
      scroller.addEventListener("scroll", update, {passive: true});
      measure();
    };
    phone.addEventListener("change", bindScroller);
    window.addEventListener("resize", resized);
    bindScroller();
    onCleanup(() => {
      list.removeEventListener("restore-row", restore);
      size.disconnect();rowSizes?.disconnect();document.fonts?.removeEventListener("loadingdone",fontChange);
      layout.disconnect();
      window.removeEventListener("resize", resized);
      phone.removeEventListener("change", bindScroller);
      scroller.removeEventListener("scroll", update);
      state.destroy();
    });
  });

  let cancelPendingFocus: (()=>void) | undefined;
  onCleanup(()=>cancelPendingFocus?.());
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
    cancelPendingFocus?.();
    draft.pinned = next;
    const target=()=>list.querySelector<HTMLAnchorElement>('[aria-posinset="' + (next + 1) + '"] a');
    // Commit the new window first. Focusing a distant pin before the keyed
    // renderer moves it back into the real window can lose focus to the body.
    target()?.scrollIntoView({block:"center",behavior:"instant"});
    update();
    target()?.focus({preventScroll:true});
    let raf=0,frames=0;
    const cancel=()=>{
      cancelAnimationFrame(raf);
      document.removeEventListener("pointerdown",cancel,true);
      document.removeEventListener("keydown",cancel,true);
      if(cancelPendingFocus===cancel)cancelPendingFocus=undefined;
    };
    const reconcile=()=>{
      if(!list.isConnected){cancel();return;}
      if(document.activeElement===document.body){
        draft.pinned=next; target()?.focus({preventScroll:true});
      }else if(document.activeElement!==target()){cancel();return;}
      if(++frames<3)raf=requestAnimationFrame(reconcile);else cancel();
    };
    cancelPendingFocus=cancel;
    document.addEventListener("pointerdown",cancel,true);
    document.addEventListener("keydown",cancel,true);
    raf=requestAnimationFrame(reconcile);
  }

  return {
    indexes, windowed, navigate,
    kind: () => {epoch();return autoUniform && count()>240 && geom?.uniform?"uniform":"measured";},
    observe(node:HTMLElement,index:Accessor<number>){
      mounted.set(node,index);
      createEffect(()=>{index();if(windowed()){rowSizes?.unobserve(node);rowSizes?.observe(node);}});
      onCleanup(()=>{mounted.delete(node);rowSizes?.unobserve(node);});
    },
    ref: (node: HTMLUListElement) => { list = node; },
    pin: (index: number) => { draft.pinned = index; },
    unpin: (index: number) => { if (s.pinned() === index) draft.pinned = -1; },
    reset() {
      draft.start = 0;
      draft.end = 24;
      draft.pinned = -1;
      measure(true);
    },
    height: () => windowed() ? ((epoch(),geom?.total)??count()*s.pitch()) - s.gap() + "px" : undefined,
    top: (index: number) => windowed() ? ((epoch(),geom?.offset(index))??index*s.pitch()) + "px" : undefined,
  };
}
