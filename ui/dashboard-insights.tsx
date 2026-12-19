import { For, Show, onCleanup, onMount, type JSX } from "solid-js";
import { createSolidStore } from "@adsq/solid-signal-store";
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
  const box=createSolidStore<{selected:number}>({selected:0},"card-rail-"+props.id);
  const s=box.store;
  let track!:HTMLUListElement;
  let observer:IntersectionObserver|undefined;
  let resize:ResizeObserver|undefined;
  let children:MutationObserver|undefined;

  const select=(index:number)=>{
    const bounded=Math.min(props.cards.length-1,Math.max(0,index));
    const first=track.children[0] as HTMLElement|undefined;
    const target=track.children[bounded] as HTMLElement|undefined;
    if(!first||!target)return;
    const instant=matchMedia("(prefers-reduced-motion: reduce)").matches;
    if(!observer) s.$draft.selected=bounded;
    track.scrollTo({left:target.offsetLeft-first.offsetLeft,behavior:instant?"instant":"smooth"});
  };
  const wire=(width:number)=>{
    observer?.disconnect();
    observer=undefined;
    if(typeof IntersectionObserver==="undefined"||width<1)return;
    observer=new IntersectionObserver(entries=>{
      const visible=entries.filter(item=>item.isIntersecting).sort((a,b)=>a.boundingClientRect.left-b.boundingClientRect.left);
      const next=visible[0]?.target.getAttribute("data-rail-probe");
      if(next!=null)s.$draft.selected=Number(next);
    },{root:track,rootMargin:"0px -"+Math.max(0,width-44)+"px 0px 0px"});
    track.querySelectorAll("[data-rail-probe]").forEach(node=>observer?.observe(node));
  };
  onMount(()=>{
    wire(track.clientWidth);
    if(typeof ResizeObserver!=="undefined"){
      resize=new ResizeObserver(()=>wire(track.clientWidth));
      resize.observe(track);
    }
    if(typeof MutationObserver!=="undefined"){
      children=new MutationObserver(()=>{
        track.scrollTo({left:0,behavior:"instant"});
        s.$draft.selected=0;
        wire(track.clientWidth);
      });
      children.observe(track,{childList:true});
    }
  });
  onCleanup(()=>{children?.disconnect();resize?.disconnect();observer?.disconnect();box.destroy();});
  const onKey=(event:KeyboardEvent)=>{
    if(event.target!==track||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    const next=event.key==="ArrowRight"?s.selected()+1:event.key==="ArrowLeft"?s.selected()-1:
      event.key==="Home"?0:event.key==="End"?props.cards.length-1:null;
    if(next!==null){event.preventDefault();select(next);}
  };

  return <section class="dashboard-insights card-rail" data-rail={props.variant??"ring"} aria-labelledby={props.id+"-title"}>
    <div class="insights-head">
      <div><h2 id={props.id+"-title"}>{props.title}</h2><Show when={props.subtitle}><p>{props.subtitle}</p></Show></div>
      <span>Przesuń po więcej</span>
    </div>
    <ul class="insights-track" id={props.id+"-track"} tabindex="0" ref={track} onKeyDown={onKey}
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
          <button type="button" aria-controls={props.id+"-track"} aria-current={s.selected()===index()?"true":undefined}
            aria-label={"Karta "+(index()+1)+" z "+props.cards.length+": "+card.label} onClick={()=>select(index())}>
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
