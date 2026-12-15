import { Show, type JSX } from "solid-js";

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
    event.preventDefault();
    event.stopPropagation();
    props.onDismiss();
  };
  return <div
    ref={element=>props.ref?.(element)}
    class={[props.inlineClass,active()?"bottom-sheet":undefined,active()?props.class:undefined].filter(Boolean).join(" ")}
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
