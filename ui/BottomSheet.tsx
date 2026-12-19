import { onCleanup, onMount, Show, type JSX } from "solid-js";
import { IconButton } from "./controls";

export type SheetHeight = "half" | "near-full" | "full";
export type SheetRadius = "square" | "compact" | "rounded" | "large";

export interface BottomSheetOptions {
  active?: boolean;
  height?: SheetHeight;
  radius?: SheetRadius;
  class?: string;
  label?: string;
  labelledBy?: string;
  header?: JSX.Element;
  footer?: JSX.Element;
  onDismiss?: () => void;
}

type BottomSheetProps = BottomSheetOptions & {
  inlineClass?: string;
  inlineTabIndex?: number;
  ref?: (element:HTMLDivElement)=>void;
  onScroll?: (event:Event)=>void;
  body?: "managed" | "custom";
  children: JSX.Element;
};

/** A controlled, non-modal surface. The caller owns focus and open state. */
export function BottomSheet(props:BottomSheetProps) {
  const active=()=>props.active??true;
  const onKeyDown=(event:KeyboardEvent)=>{
    if(!active()||!props.onDismiss||event.defaultPrevented||event.key!=="Escape")return;
    // A native dialog inside the route sheet owns its Escape/cancel event.
    if(event.target instanceof Element && event.target.closest("dialog[open]"))return;
    event.preventDefault();
    event.stopPropagation();
    props.onDismiss();
  };
  return <div
    ref={element=>props.ref?.(element)}
    class={[props.inlineClass,active()?"bottom-sheet rounded-surface":undefined,active()?props.class:undefined].filter(Boolean).join(" ")}
    data-sheet-height={active()?props.height??"near-full":undefined}
    data-sheet-radius={active()?props.radius??"large":undefined}
    role={active()?"region":undefined}
    aria-label={active()?props.label:undefined}
    aria-labelledby={active()?props.labelledBy:undefined}
    tabindex={active()?(props.onDismiss?0:undefined):props.inlineTabIndex}
    onKeyDown={onKeyDown}
    onScroll={props.onScroll}>
    <Show when={active()&&props.header!=null}><div class="bottom-sheet-header">{props.header}</div></Show>
    {props.body==="custom"?props.children:<div class="bottom-sheet-content">{props.children}</div>}
    <Show when={active()&&props.footer!=null}><div class="bottom-sheet-footer">{props.footer}</div></Show>
  </div>;
}

type SurfaceDialogProps = {
  open: boolean;
  title: string;
  labelledBy: string;
  class?: string;
  inlineWhenClosed?: boolean;
  onDismiss?: () => void;
  children: JSX.Element;
};

/** The same rounded surface as the route sheet, with native modal focus/inertness. */
export function SurfaceDialog(props: SurfaceDialogProps) {
  return <Show when={props.open} fallback={props.inlineWhenClosed ? props.children : undefined}>
    <MountedSurfaceDialog {...props}/>
  </Show>;
}

function MountedSurfaceDialog(props: SurfaceDialogProps) {
  let dialog!: HTMLDialogElement;
  let title!: HTMLHeadingElement;
  let opener: HTMLElement | null = null;
  onMount(() => {
    opener=document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    title.focus({ preventScroll:true });
  });
  onCleanup(() => { if (dialog.open) dialog.close(); });
  const dismiss = () => {
    if (!props.onDismiss) return;
    dialog.close();
    props.onDismiss();
    queueMicrotask(() => { if (opener?.isConnected) opener.focus({ preventScroll:true }); });
  };
  return <dialog ref={dialog} class={"rounded-surface workspace-dialog " + (props.class ?? "")}
    aria-labelledby={props.labelledBy}
    onCancel={event => { event.preventDefault(); dismiss(); }}>
    <header class="workspace-dialog-head">
      <h2 ref={title} tabindex="-1" id={props.labelledBy}>{props.title}</h2>
      <Show when={props.onDismiss}>
        <IconButton type="button" aria-label="Zamknij okno" onClick={dismiss}>×</IconButton>
      </Show>
    </header>
    <div class="workspace-dialog-body">{props.children}</div>
  </dialog>;
}
