import { Show, type JSX } from "solid-js";
import "./workspace-heading.css";

/** Shared semantics and typography; the route provides the copy and optional detail. */
export function WorkspacePageHeader(props:{
  id:string;
  eyebrow:string;
  title:JSX.Element;
  description?:string;
  class?:string;
  descriptionReference?:string;
  children?:JSX.Element;
}) {
  return <section class={"intro workspace-page-header"+(props.class?" "+props.class:"")} aria-labelledby={props.id}>
    <span class="eyebrow">{props.eyebrow}</span>
    <h1 id={props.id} tabindex="-1">{props.title}</h1>
    <Show when={props.descriptionReference} fallback={<Show when={props.description}>{text=><p>{text()}</p>}</Show>}>{reference=>
      <div class="workspace-heading-description">
        <p aria-hidden="true" class="workspace-heading-reference">{reference()}</p>
        <Show when={props.description}>{text=><p class="workspace-heading-copy">{text()}</p>}</Show>
      </div>
    }</Show>
    {props.children}
  </section>;
}


/** The same-level pages share this title and slot. The reference line
 * reserves the original Markets title height, including when a description wraps. */
export type WorkspaceHeadingData = {
  id:string;title:string;description?:string;expanded:boolean;referenceDescription:string;
};
export function WorkspaceRouteHeader(props:WorkspaceHeadingData) {
  return <div class={(props.expanded?"markets-scene":"markets-classic-heading")+" workspace-heading"}>
    <WorkspacePageHeader id={props.id} title={props.title} eyebrow="SYMULACJA RYNKU"
      description={props.description} descriptionReference={props.referenceDescription}
      class={(props.expanded?"markets-legacy-copy":"market-intro")+" market-directory-heading"}/>
  </div>;
}
