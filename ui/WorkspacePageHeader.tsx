import { Show, type JSX } from "solid-js";
import "./workspace-heading.css";

export type WorkspaceHeadingData = {
  id:string;
  title:JSX.Element;
  eyebrow?:string;
  description?:string;
  class?:string;
  details?:JSX.Element;
  action?:JSX.Element;
};

/** A single heading/semantic landmark for every route and phone presentation. */
export function WorkspaceRouteHeader(props:WorkspaceHeadingData) {
  return <header class={"workspace-heading workspace-page-header"+(props.class?" "+props.class:"")} aria-labelledby={props.id}>
    <div class="workspace-heading-body">
      <Show when={props.eyebrow}><span class="eyebrow">{props.eyebrow}</span></Show>
      <h1 id={props.id} tabindex="-1">{props.title}</h1>
      <p class="workspace-heading-copy">{props.description??""}</p>
      {props.details}
    </div>
    {props.action}
  </header>;
}
