import { For, Show, type JSX } from "solid-js";
import { createSnapNavigation } from "./snap-navigation";
import "./card-rails.css";

export type Insight = {
  label: string;
  value: () => JSX.Element;
  detail: () => JSX.Element;
  motif: "orbit" | "grid" | "wave" | "rings";
  href: string;
  size?: "square" | "narrow" | "wide";
  time?: {date:string; label:string};
  external?: boolean;
};
type RailNavigation={href:(path:string)=>string;open:(event:MouseEvent,path:string)=>void};
type RailProps=RailNavigation & {
  id:string; title:string; subtitle?:string; cards:readonly Insight[];
  variant?:"ring"|"discover"|"news";
  listLabel?:string;
};
const themes={square:"--rail-square",narrow:"--rail-narrow",wide:"--rail-wide"} as const;

/** Native snap owns touch and momentum. A narrow, resized observer root tracks
 * card starts; no scroll callbacks or per-frame geometry reads. */
export function CardRail(props:RailProps) {
  const nav=createSnapNavigation(props.id,()=>props.cards.length);
  return <section class="dashboard-insights card-rail" data-rail={props.variant??"ring"} aria-labelledby={props.id+"-title"}>
    <div class="insights-head">
      <div><h2 id={props.id+"-title"}>{props.title}</h2><Show when={props.subtitle}><p>{props.subtitle}</p></Show></div>
      <span>Przesuń po więcej</span>
    </div>
    <ul class="insights-track" id={props.id+"-track"} tabindex="0" ref={nav.ref} onKeyDown={nav.onKey}
      aria-label={props.listLabel??props.title}
      style={{"--rail-last":"var("+themes[props.cards.at(-1)?.size??"square"]+")"}}>
      <For each={props.cards}>{(card,index)=>
        <li class="insight" data-motif={card.motif} data-card-size={card.size??"square"}>
          <span class="rail-probe" data-rail-probe={index()} aria-hidden="true"/>
          <a href={card.external?card.href:props.href(card.href)} target={card.external?"_blank":undefined} rel={card.external?"noopener noreferrer":undefined} onClick={event=>{if(!card.external)props.open(event,card.href);}}>
            <span class="insight-cap"><span>{String(index()+1).padStart(2,"0")}</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M5 19 19 5m-8 0h8v8"/>
              </svg>
            </span>
            <span class="insight-label">{card.label}</span>
            <strong>{card.value()}</strong>
            <span class="insight-detail">{card.detail()}</span>
            <Show when={card.time}>{time=><time class="rail-time" datetime={time().date}>{time().label}</time>}</Show>
          </a>
        </li>
      }</For>
    </ul>
    <Show when={props.cards.length>1}>
      <div class="rail-pagination" role="group" aria-label={"Karty: "+props.title}>
        <For each={props.cards}>{(card,index)=>
          <button type="button" aria-controls={props.id+"-track"} aria-current={nav.selected()===index()?"true":undefined}
            aria-label={"Karta "+(index()+1)+" z "+props.cards.length+": "+card.label} onClick={()=>nav.select(index())}>
            <span aria-hidden="true"/>
          </button>
        }</For>
      </div>
    </Show>
  </section>;
}

export function DashboardInsights(props:RailNavigation & {cards:readonly Insight[]}) {
  return <CardRail {...props} id="insights" title="Rynek w skrócie" listLabel="Skróty i dane rynkowe"/>;
}
