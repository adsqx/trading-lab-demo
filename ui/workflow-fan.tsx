import { For, Show, onCleanup } from "solid-js";
import { createSolidStore } from "@adsq/solid-signal-store";
import { NavIcon } from "./NavIcon";
import { IconButton } from "./controls";
import "./workflow-fan.css";

const workflows = [
  { icon:"markets", tag:"KATALOG", title:"Rynki", detail:"Znajdź instrument i otwórz wykres.", action:"Otwórz rynki", path:"/rynki" },
  { icon:"analytics", tag:"OBSERWACJA", title:"Analityka", detail:"Porównaj ruchy, obroty i rozkład rynku.", action:"Otwórz analitykę", path:"/analityka" },
  { icon:"orders", tag:"PORTFEL TESTOWY", title:"Zlecenia", detail:"Stan i szczegóły zleceń testowych.", action:"Otwórz zlecenia", path:"/zlecenia" },
] as const;

export function WorkflowFan(props: { href:(path:string)=>string; open:(event:MouseEvent,path:string)=>void }) {
  const box=createSolidStore<{selected:number}>({selected:0},"workspace-workflow-fan");
  const s=box.store;
  const count=workflows.length;
  const buttons: HTMLButtonElement[]=[];
  let touch: {x:number;y:number}|undefined;
  const select=(index:number)=>{s.$draft.selected=(index+count)%count;};
  const step=(delta:number)=>select(s.selected()+delta);
  const position=(index:number)=>(index-s.selected()+count)%count;
  onCleanup(()=>box.destroy());
  const keyboard=(event:KeyboardEvent)=>{
    const selected=s.selected();
    const next=event.key==="ArrowRight"?selected+1:event.key==="ArrowLeft"?selected-1:event.key==="Home"?0:event.key==="End"?count-1:null;
    if(next===null||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    event.preventDefault();
    select(next);
    buttons[(next+count)%count]?.focus({preventScroll:true});
  };

  return <section class="workflow-fan" aria-labelledby="workflow-fan-title">
    <div class="workflow-intro">
      <span class="workflow-kicker">TWÓJ OBSZAR ROBOCZY</span>
      <h2 id="workflow-fan-title">Co chcesz sprawdzić?</h2>
      <p>Wybierz kartę i przejdź prosto do narzędzia.</p>
    </div>
    <div class="workflow-stage" role="group" aria-label="Wybór narzędzia"
      onTouchStart={event=>{const t=event.touches[0];touch=t?{x:t.clientX,y:t.clientY}:undefined;}}
      onTouchCancel={()=>{touch=undefined;}}
      onTouchEnd={event=>{
        const t=event.changedTouches[0],start=touch;
        touch=undefined;
        if(!t||!start)return;
        const x=t.clientX-start.x,y=t.clientY-start.y;
        if(Math.abs(x)>46&&Math.abs(x)>Math.abs(y)*1.3)step(x<0?1:-1);
      }}>
      <For each={workflows}>{(item,index)=>
        <div class="workflow-card" data-workflow={item.icon} data-position={position(index())}>
          <button type="button" class="workflow-card-select"
            aria-label={"Pokaż: "+item.title} aria-pressed={s.selected()===index()}
            ref={element=>{buttons[index()]=element;}}
            onFocus={()=>select(index())} onClick={()=>select(index())} onKeyDown={keyboard}>
            <span class="workflow-card-number">{String(index()+1).padStart(2,"0")}</span>
            <span class="workflow-symbol" aria-hidden="true"><NavIcon name={item.icon}/></span>
            <span class="workflow-tag">{item.tag}</span>
            <strong>{item.title}</strong>
            <span class="workflow-description">{item.detail}</span>
          </button>
          <Show when={s.selected()===index()}>
            <a class="workflow-open" href={props.href(item.path)} onClick={event=>props.open(event,item.path)}>
              {item.action}<span aria-hidden="true">↗</span>
            </a>
          </Show>
        </div>
      }</For>
    </div>
    <div class="workflow-steps">
      <span class="workflow-count" aria-live="polite">{String(s.selected()+1).padStart(2,"0")} / {String(count).padStart(2,"0")}</span>
      <div class="rail-pagination" role="group" aria-label="Karty narzędzi">
        <For each={workflows}>{(item,index)=>
          <button type="button" aria-label={"Karta: "+item.title} aria-current={s.selected()===index()?"true":undefined}
            onClick={()=>select(index())}><span aria-hidden="true"/></button>
        }</For>
      </div>
      <div class="workflow-step-arrows">
        <IconButton type="button" aria-label="Poprzednie narzędzie" onClick={()=>step(-1)}>‹</IconButton>
        <IconButton type="button" aria-label="Następne narzędzie" onClick={()=>step(1)}>›</IconButton>
      </div>
    </div>
  </section>;
}
