import { Index, Show, type JSX } from "solid-js";
import { PanelCard } from "./PanelCard";

export type SummaryField={label:string;value:JSX.Element;tone?:string;hint?:string;};

export function SummaryWidget(props:{title:string;subtitle?:string;fields:readonly SummaryField[];note?:JSX.Element;class?:string}) {
 return <PanelCard class={"summary"+(props.class?" "+props.class:"")}>
   <div class="card-head"><b>{props.title}</b><span>{props.subtitle}</span></div>
   <dl><Index each={props.fields}>{field=><div><dt>{field().label}</dt><dd class={field().tone} title={field().hint}>{field().value}</dd></div>}</Index></dl>
   <Show when={props.note!=null}><div class="summary-note">{props.note}</div></Show>
 </PanelCard>;
}
