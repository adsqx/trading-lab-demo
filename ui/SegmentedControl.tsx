import { Toggle } from "./controls";
import { For, type JSX } from "solid-js";

export type Segment<T extends string> = {
  value: T;
  label: string;
};

type Props<T extends string> = {
  options: readonly Segment<T>[];
  value: T;
  onChange: (value:T)=>void;
  label: string;
  variant?: "seg" | "chart-toolbar";
  class?: string;
  isDisabled?: (value:T)=>boolean;
  children?: JSX.Element;
};

/** Controlled buttons: the caller keeps the selection and handles its effects. */
export function SegmentedControl<T extends string>(props:Props<T>) {
  const appearance=()=>props.variant??"seg";
  return <div
    class={props.class?appearance()+" "+props.class:appearance()}
    role="group"
    aria-label={props.label}>
    <For each={props.options}>{option=><Toggle
      type="button"
      classList={{selected:appearance()==="seg"&&props.value===option.value}}
      aria-pressed={props.value===option.value}
      disabled={props.isDisabled?.(option.value)}
      onClick={()=>props.onChange(option.value)}>
      {option.label}
    </Toggle>}</For>
    {props.children}
  </div>;
}
