import type { JSX } from "solid-js";

export type CardRadius = "square" | "compact" | "rounded" | "pill";

export function PanelCard(props: { class?: string; radius?: CardRadius; id?: string; label?: string; tabIndex?: number; children: JSX.Element }) {
  return <section class={props.class ? "card " + props.class : "card"} data-radius={props.radius}
    id={props.id} aria-label={props.label} tabindex={props.tabIndex}>{props.children}</section>;
}
