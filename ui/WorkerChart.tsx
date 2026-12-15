import { Button, IconButton, Toggle } from "./controls";
import {For,onCleanup,onMount,Show} from "solid-js";
import {createSolidStore} from "@adsq/solid-signal-store";
import type {ChartWorkerInput,ChartWorkerOutput,ChartInfo} from "./candle-worker";
import type {ChartPalette} from "./chart-canvas";
import type {Gesture} from "./chart-viewport";
import {exact,chartClock} from "./chart-layout";
import {type ChartInterval} from "./market-stream";

export function workerCanvasAvailable(){
  return typeof Worker!=="undefined"&&typeof HTMLCanvasElement!=="undefined"&&"transferControlToOffscreen" in HTMLCanvasElement.prototype;
}
const fields=[["O","open"],["H","high"],["L","low"],["C","close"],["Wol.","volume"]] as const;
const keyboard:Record<string,Gesture>={
  ArrowLeft:{action:"step",by:-1},ArrowRight:{action:"step",by:1},
  "+":{action:"zoom",factor:1.3},"=":{action:"zoom",factor:1.3},"-":{action:"zoom",factor:1/1.3},
  Escape:{action:"escape"},Home:{action:"reset"},Enter:{action:"place"},Delete:{action:"undo"},
};
export function WorkerChart(props:{
  series:{symbol:string;interval:ChartInterval};tall?:boolean;theme:string;
}){
  let canvas!:HTMLCanvasElement;
  let configNode!:HTMLDivElement;
  const controller=createSolidStore<{info:ChartInfo;failed:boolean}>({failed:false,info:{
    drawing:false,pending:false,lines:0,history:false,count:0,zoom:1,
  }},"worker-chart");
  const store=controller.store;
  onCleanup(()=>controller.destroy());
  const info=()=>store.info();
  const current=()=>info().selected??info().active;
  const interval=props.series.interval;
  let worker:Worker|undefined;
  const gesture=(value:Gesture)=>worker?.postMessage({kind:"gesture",value} satisfies ChartWorkerInput);
  let drag:{id:number;x:number;y:number;last:number;moved:boolean}|undefined;
  const pointer=(e:PointerEvent,action:"select"|"move")=>{
    const rect=canvas.getBoundingClientRect();
    gesture({action,x:e.clientX-rect.left,y:e.clientY-rect.top});
  };
  function down(e:PointerEvent){
    if(!e.isPrimary||e.button!==0)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,last:e.clientX,moved:false};
    canvas.setPointerCapture(e.pointerId);
  }
  function move(e:PointerEvent){
    if(!e.isPrimary)return;
    if(!drag){if(e.pointerType==="mouse")pointer(e,"move");return;}
    if(drag.id!==e.pointerId)return;
    if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return;
    drag.moved=true;
    if(info().drawing)pointer(e,"move");
    else gesture({action:"pan",delta:e.clientX-drag.last});
    drag.last=e.clientX;
  }
  function up(e:PointerEvent){
    if(!drag||drag.id!==e.pointerId)return;
    if(!drag.moved||info().drawing)pointer(e,"select");
    drag=undefined;
  }
  function key(e:KeyboardEvent){
    if(e.altKey||e.ctrlKey||e.metaKey||!Object.hasOwn(keyboard,e.key))return;
    if(e.key==="Escape"&&!info().selected&&!info().drawing)return;
    e.preventDefault();e.stopPropagation();gesture(keyboard[e.key]);
  }
  onMount(()=>{
    let observer:ResizeObserver|undefined,configObserver:MutationObserver|undefined;
    let startup:ReturnType<typeof setTimeout>|undefined;
    const wheel=(e:WheelEvent)=>{
      // Leave normal wheel/touch scrolling to the dashboard.
      if(!e.shiftKey||!e.deltaY)return;
      e.preventDefault();
      gesture({action:"zoom",x:e.clientX-canvas.getBoundingClientRect().left,factor:e.deltaY>0?1/1.2:1.2});
    };
    const stop=()=>{
      worker?.terminate();worker=undefined;observer?.disconnect();configObserver?.disconnect();
      clearTimeout(startup);window.removeEventListener("resize",sendConfig);
      canvas.removeEventListener("wheel",wheel);
    };
    const fatal=()=>{stop();store.$draft.failed=true;};
    function send(data:ChartWorkerInput,transfer:Transferable[]=[]){worker?.postMessage(data,transfer);}
    function sendConfig(){
      const css=getComputedStyle(canvas);
      const style=(key:string)=>css.getPropertyValue("--"+key).trim();
      const palette:ChartPalette={muted:style("muted"),ink:style("ink"),accent:style("accent"),negative:style("negative"),positive:style("positive"),rail:style("rail"),border:style("border")};
      const width=canvas.clientWidth,height=canvas.clientHeight;
      if(width>0&&height>0)send({kind:"config",size:{width,height,tall:configNode.dataset.tall==="true",dpr:Math.min(3,devicePixelRatio||1)},palette});
    }
    onCleanup(stop);
    if(!workerCanvasAvailable()){fatal();return;}
    try{
      worker=new Worker(new URL("./candle-worker.ts",import.meta.url),{type:"module",name:"trading-candles"});
      worker.onerror=fatal;
      worker.onmessage=({data}:MessageEvent<ChartWorkerOutput>)=>{
        if(data.kind==="fatal"){fatal();return;}
        clearTimeout(startup);
        if(data.kind==="summary")store.$draft.info=data.info;
      };
      const surface=canvas.transferControlToOffscreen();
      send({kind:"init",canvas:surface,...props.series},[surface]);
      observer=new ResizeObserver(sendConfig);observer.observe(canvas);
      configObserver=new MutationObserver(sendConfig);configObserver.observe(configNode,{attributes:true,attributeFilter:["data-theme","data-risk","data-tall","data-running"]});
      window.addEventListener("resize",sendConfig);canvas.addEventListener("wheel",wheel,{passive:false});
      startup=setTimeout(fatal,10000);
      sendConfig();
    } catch {fatal();}
  });
  return <div class="chart-workbench" data-tall={String(!!props.tall)} data-theme={props.theme} ref={configNode}>
    <Show when={!store.failed()} fallback={<p role="status" class="chart-failed">Nie udało się uruchomić wykresu. Sprawdź obsługę OffscreenCanvas lub spróbuj ponownie w aktualnej przeglądarce.</p>}>
      <div class="chart-readout">
        <time>{current()?chartClock(current()!.time,interval):"—"}</time>
        <dl class="candle-legend" aria-label={info().selected?"Wybrana świeca":"Ostatnia świeca"}>
          <For each={fields}>{([label,key])=><div><dt>{label}</dt><dd>{exact(current()?.[key])}</dd></div>}</For>
        </dl>
      </div>
      <div class="canvas-plot">
        <canvas class="chart worker-chart" role="application" tabindex="0"
          aria-label={"Wykres świec "+props.series.symbol+", "+interval+". Strzałki wybierają świecę, plus i minus zmieniają skalę. Enter ustawia punkt linii. Home wraca do bieżącej ceny."}
          data-visible-bars={info().count} data-history={String(info().history)} data-line-count={info().lines}
          ref={canvas} onPointerDown={down} onPointerMove={move} onPointerUp={up}
          onPointerCancel={()=>{drag=undefined;gesture({action:"leave"});}}
          onPointerLeave={()=>{if(!drag)gesture({action:"leave"});}} onKeyDown={key}/>
        <Show when={!info().active}><div class="canvas-placeholder">{"Przygotowuję wykres…"}</div></Show>
      </div>
      <div class="chart-tools" role="group" aria-label="Narzędzia wykresu">
        <IconButton type="button" aria-label="Oddal wykres" disabled={info().zoom<=.25} onClick={()=>gesture({action:"zoom",factor:1/1.3})}>−</IconButton>
        <IconButton type="button" aria-label="Przybliż wykres" disabled={info().zoom>=5} onClick={()=>gesture({action:"zoom",factor:1.3})}>+</IconButton>
        <Toggle type="button" aria-pressed={info().drawing} onClick={()=>gesture({action:"draw"})}>Linia</Toggle>
        <Button type="button" disabled={!info().pending&&!info().lines} aria-label="Cofnij linię" onClick={()=>gesture({action:"undo"})}>Cofnij</Button>
        <Show when={info().lines>1}><Button type="button" onClick={()=>gesture({action:"clear"})}>Wyczyść</Button></Show>
        <Button type="button" class="chart-return" aria-label="Przywróć widok wykresu" onClick={()=>gesture({action:"reset"})}>{info().history?"Do teraz":"Reset"}</Button>
      </div>
      <Show when={info().drawing}><p class="chart-draw-hint" role="status">{info().pending?"Wskaż koniec linii.":"Wskaż początek i koniec linii."}</p></Show>
      <div class="market-strip candle-live"><span>Symulacja · {interval}</span><span>Dane syntetyczne</span></div>
    </Show>
  </div>;
}
