import { Button, IconButton, Toggle } from "./controls";
import {For,onCleanup,onMount,Show} from "solid-js";
import {createSolidStore} from "@adsq/solid-signal-store";
import type {ChartDriver,ChartInfo,ChartOutput} from "./chart-runtime";
import {createWorkerDriver,workerCanvasAvailable} from "./chart-driver";
import type {ChartPalette} from "./chart-canvas";
import type {Gesture, ViewCheckpoint} from "./chart-viewport";
import {exact,chartClock} from "./chart-layout";
import {type ChartInterval} from "./market-stream";

type ChartMode = "worker" | "main";
const fields=[["O","open"],["H","high"],["L","low"],["C","close"],["Wol.","volume"]] as const;
const keyboard:Record<string,Gesture>={
  ArrowLeft:{action:"step",by:-1},ArrowRight:{action:"step",by:1},
  "+":{action:"zoom",factor:1.3},"=":{action:"zoom",factor:1.3},"-":{action:"zoom",factor:1/1.3},
  Escape:{action:"escape"},Home:{action:"reset"},Enter:{action:"place"},Delete:{action:"undo"},
};
export function WorkerChart(props:{
  series:{symbol:string;interval:ChartInterval};tall?:boolean;theme:string;
}){
  let configNode!:HTMLDivElement;
  const controller=createSolidStore<{info:ChartInfo;mode:ChartMode | null}>({mode:workerCanvasAvailable() ? "worker" : "main",info:{
    drawing:false,pending:false,lines:0,history:false,count:0,zoom:1,
  }},"worker-chart");
  const store=controller.store;
  onCleanup(()=>controller.destroy());
  const info=()=>store.info();
  const current=()=>info().selected??info().active;
  const interval=props.series.interval;
  let driver: ChartDriver | undefined;
  let checkpoint: ViewCheckpoint | undefined;
  let restoreFocus = false;
  const gesture=(value:Gesture)=>driver?.send({kind:"gesture",value});
  function surface(mode: ChartMode) {
    let canvas!: HTMLCanvasElement;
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
    onMount(() => {
      let observer: ResizeObserver | undefined;
      let configObserver: MutationObserver | undefined;
      let disposed = false;
      let local: ChartDriver | undefined;

      function wheel(event: WheelEvent) {
        // Leave normal wheel/touch scrolling to the dashboard.
        if (!event.shiftKey || !event.deltaY) return;
        event.preventDefault();
        gesture({action:"zoom", x:event.clientX - canvas.getBoundingClientRect().left,
          factor:event.deltaY > 0 ? 1/1.2 : 1.2});
      }

      function receive(message: ChartOutput) {
        if (disposed) return;
        if (message.kind === "fatal") {
          restoreFocus = document.activeElement === canvas;
          store.$draft.mode = mode === "worker" ? "main" : null;
          return;
        }
        checkpoint = message.checkpoint ?? checkpoint;
        store.$draft.info = message.info;
      }

      function sendConfig() {
        if (disposed) return;
        const css = getComputedStyle(canvas);
        const style = (key: string) => css.getPropertyValue("--" + key).trim();
        const palette: ChartPalette = {
          muted:style("muted"), ink:style("ink"), accent:style("accent"),
          negative:style("negative"), positive:style("positive"), rail:style("rail"),
          border:style("border"),
        };
        const width = canvas.clientWidth, height = canvas.clientHeight;
        if (width > 0 && height > 0) local?.send({kind:"config", size:{
          width, height, tall:configNode.dataset.tall === "true", dpr:Math.min(3, devicePixelRatio || 1),
        }, palette});
      }

      onCleanup(() => {
        disposed = true;
        if (driver === local) driver = undefined;
        local?.dispose();
        observer?.disconnect();
        configObserver?.disconnect();
        window.removeEventListener("resize", sendConfig);
        canvas.removeEventListener("wheel", wheel);
      });

      async function start() {
        if (mode === "worker") {
          local = createWorkerDriver(canvas, props.series, receive);
        } else {
          if (restoreFocus) canvas.focus({preventScroll:true});
          const {createChartRuntime} = await import("./chart-runtime");
          if (disposed) return;
          const context = canvas.getContext("2d");
          if (!context) return receive({kind:"fatal"});
          local = createChartRuntime(context, props.series, receive, checkpoint);
        }
        driver = local;
        if (typeof ResizeObserver !== "undefined") {
          observer = new ResizeObserver(sendConfig);
          observer.observe(canvas);
        }
        configObserver = new MutationObserver(sendConfig);
        configObserver.observe(configNode, {attributes:true, attributeFilter:["data-theme","data-tall"]});
        window.addEventListener("resize", sendConfig);
        canvas.addEventListener("wheel", wheel, {passive:false});
        sendConfig();
      }
      void start().catch(() => receive({kind:"fatal"}));
    });
    return <canvas data-renderer={mode} class="chart worker-chart" role="application" tabindex="0"
            aria-label={"Wykres świec "+props.series.symbol+", "+interval+". Strzałki wybierają świecę, plus i minus zmieniają skalę. Enter ustawia punkt linii. Home wraca do bieżącej ceny."}
            data-visible-bars={info().count} data-history={String(info().history)} data-line-count={info().lines}
            ref={canvas} onPointerDown={down} onPointerMove={move} onPointerUp={up}
            onPointerCancel={()=>{drag=undefined;gesture({action:"leave"});}}
            onPointerLeave={()=>{if(!drag)gesture({action:"leave"});}} onKeyDown={key}/>;
  }

  return <div class="chart-workbench" data-tall={String(!!props.tall)} data-theme={props.theme} ref={configNode}>
    <Show when={store.mode() !== null} fallback={<p role="status" class="chart-failed">Nie udało się uruchomić wykresu. Przeglądarka nie udostępnia działającej powierzchni Canvas 2D.</p>}>
      <div class="chart-readout">
        <time>{current()?chartClock(current()!.time,interval):"—"}</time>
        <dl class="candle-legend" aria-label={info().selected?"Wybrana świeca":"Ostatnia świeca"}>
          <For each={fields}>{([label,key])=><div><dt>{label}</dt><dd>{exact(current()?.[key])}</dd></div>}</For>
        </dl>
      </div>
      <div class="canvas-plot">
        <Show keyed when={store.mode()}>{surface}</Show>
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
