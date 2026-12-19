import { Button, IconButton, Toggle } from "./controls";
import {createEffect,For,onCleanup,onMount,Show} from "solid-js";
import {createSolidStore} from "@adsq/solid-signal-store";
import type {ChartDriver,ChartInfo,ChartOutput,ChartSeries} from "./chart-runtime";
import {CHART_MAX_CANDLES} from "./chart-transport";
import {createWorkerDriver,workerCanvasAvailable} from "./chart-driver";
import type {ChartPalette} from "./chart-canvas";
import type {Gesture, ViewCheckpoint} from "./chart-viewport";
import {exact,chartClock} from "./chart-layout";
import type {Candle} from "./model";

type ChartMode = "worker" | "main";
type Surface = 1 | 2 | 3;
type ChartPhase = "starting" | "worker" | "recovering" | "fallback" | "disposed";
let chartGeneration = 0;
const noRows: readonly Candle[] = [];
const fields=[["O","open"],["H","high"],["L","low"],["C","close"],["Wol.","volume"]] as const;
const keyboard:Record<string,Gesture>={
  ArrowLeft:{action:"step",by:-1},ArrowRight:{action:"step",by:1},
  "+":{action:"zoom",factor:1.3},"=":{action:"zoom",factor:1.3},"-":{action:"zoom",factor:1/1.3},
  Escape:{action:"escape"},Home:{action:"reset"},Enter:{action:"place"},Delete:{action:"undo"},
};
export function WorkerChart(props:{
  series:ChartSeries;rows?:readonly Candle[];tall?:boolean;theme:string;
}){
  let configNode!:HTMLDivElement;
  const controller=createSolidStore<{info:ChartInfo;surface:Surface | null;phase:ChartPhase}>({
    surface:workerCanvasAvailable() ? 1 : 3, phase:"starting", info:{
    drawing:false,pending:false,lines:0,history:false,count:0,zoom:1,
  }},"worker-chart");
  const store=controller.store;
  const info=()=>store.info();
  const current=()=>info().selected??info().active;
  const interval=props.series.interval;
  const spot=props.series.source==="spot";
  let driver: ChartDriver | undefined;
  let checkpoint: ViewCheckpoint | undefined;
  let restoreFocus = false;
  let generation = 0, restarts = 0, failures = 0, previousDrops = 0;
  let diagnosticsActive = false;
  let sendRows: ((rows: readonly Candle[]) => void) | undefined;

  function publishDiagnostics(mode: ChartPhase, drawMs?: number, includeQueue = true) {
    const queue = includeQueue ? driver?.stats?.() : undefined;
    (configNode?.isConnected ? configNode : window).dispatchEvent(new CustomEvent(
      "trading-lab:chart-diagnostics",
      { bubbles:true, detail:{
        mode, generation, restarts, failures, drawMs,
        queueDepth:queue?.queueDepth ?? 0, droppedInputs:previousDrops + (queue?.droppedInputs ?? 0),
      } },
    ));
  }
  onMount(() => {
    diagnosticsActive = !!document.querySelector("[data-diagnostics-active]");
    function toggle(event: Event) {
      const active: unknown = (event as CustomEvent<{active?:unknown}>).detail?.active;
      if (typeof active !== "boolean") return;
      if (active !== diagnosticsActive) {
        diagnosticsActive = active;
        driver?.send({kind:"diagnostics",active});
      }
      if (active) publishDiagnostics(store.phase());
    }
    window.addEventListener("trading-lab:diagnostics-toggle", toggle);
    onCleanup(() => window.removeEventListener("trading-lab:diagnostics-toggle", toggle));
  });
  onCleanup(() => {
    publishDiagnostics("disposed");
    controller.destroy();
  });
  if (spot) createEffect(() => {
    const latest = props.rows ?? noRows;
    sendRows?.(latest);
  });
  const gesture=(value:Gesture)=>driver?.send({kind:"gesture",value});

  function surface(id: Surface) {
    const mode: ChartMode = id===3?"main":"worker";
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
      let configured = false;
      let lastRows: readonly Candle[] | undefined;
      generation = ++chartGeneration;
      publishDiagnostics(store.phase());

      function offerRows(rows: readonly Candle[]) {
        if (disposed || !configured || lastRows === rows) return;
        lastRows = rows;
        local?.send({kind:"candles",rows:rows.slice(-CHART_MAX_CANDLES)});
      }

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
          failures++;
          previousDrops += local?.stats?.().droppedInputs ?? 0;
          // Offscreen transfer cannot be undone. One fresh Worker/canvas retry
          // per chart lifetime, then a different canvas on the main thread.
          if (id === 1) restarts++;
          const next = id===1?2:id===2?3:null;
          const phase = next === null ? "disposed" : "recovering";
          store.$draft.phase = phase;
          publishDiagnostics(phase, undefined, false);
          store.$draft.surface = next;
          return;
        }
        checkpoint = message.checkpoint ?? checkpoint;
        store.$draft.info = message.info;
        const phase = mode === "worker" ? "worker" : "fallback";
        const transition = store.phase() !== phase;
        if (transition) store.$draft.phase = phase;
        if (transition || (diagnosticsActive && message.drawMs !== undefined)) {
          publishDiagnostics(phase, diagnosticsActive ? message.drawMs : undefined);
        }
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
        if (width <= 0 || height <= 0) return;
        local?.send({kind:"config", size:{
          width, height, tall:configNode.dataset.tall === "true", dpr:Math.min(3, devicePixelRatio || 1),
        }, palette});
        if (!configured) {
          configured = true;
          if (spot) offerRows(props.rows ?? noRows);
          if (diagnosticsActive) local?.send({kind:"diagnostics",active:true});
        }
      }

      onCleanup(() => {
        disposed = true;
        if (driver === local) driver = undefined;
        if (sendRows === offerRows) sendRows = undefined;
        local?.dispose();
        observer?.disconnect();
        configObserver?.disconnect();
        window.removeEventListener("resize", sendConfig);
        canvas.removeEventListener("wheel", wheel);
      });

      async function start() {
        if (restoreFocus) {
          restoreFocus = false;
          canvas.focus({preventScroll:true});
        }
        if (mode === "worker") {
          local = createWorkerDriver(canvas, props.series, receive, checkpoint);
        } else {
          const {createChartRuntime} = await import("./chart-runtime");
          if (disposed) return;
          const context = canvas.getContext("2d");
          if (!context) return receive({kind:"fatal"});
          local = createChartRuntime(context, props.series, receive, checkpoint);
        }
        driver = local;
        if (spot) sendRows = offerRows;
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

  return <div class="chart-workbench" data-tall={String(!!props.tall)} data-theme={props.theme}
      data-chart-phase={store.phase()} data-chart-surface={store.surface() ?? undefined} ref={configNode}>
    <Show when={store.surface() !== null} fallback={<p role="status" class="chart-failed">Nie udało się uruchomić wykresu. Przeglądarka nie udostępnia działającej powierzchni Canvas 2D.</p>}>
      <div class="chart-readout">
        <time>{current()?chartClock(current()!.time,interval):"—"}</time>
        <dl class="candle-legend" aria-label={info().selected?"Wybrana świeca":"Ostatnia świeca"}>
          <For each={fields}>{([label,key])=><div><dt>{label}</dt><dd>{exact(current()?.[key])}</dd></div>}</For>
        </dl>
      </div>
      <div class="canvas-plot">
        <Show keyed when={store.surface()}>{surface}</Show>
        <Show when={store.phase()==="recovering" || !info().active}>
          <div class="canvas-placeholder" role="status">{store.phase()==="recovering"
            ? "Przywracam wykres…" : spot?"Czekam na dane giełdowe…":"Przygotowuję wykres…"}</div>
        </Show>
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
      <div class="market-strip candle-live"><span>{spot?"Binance Spot · rynek":"Symulacja"} · {interval}</span>
        <span>{spot?(info().active?"Dane giełdowe":"Brak świec"):"Dane syntetyczne"}</span></div>
    </Show>
  </div>;
}
