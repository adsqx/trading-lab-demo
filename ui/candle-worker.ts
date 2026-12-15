import {drawCandles,type ChartPalette,type PlotSize} from "./chart-canvas";
import {candles,type ChartInterval} from "./market-stream";
import {ChartView,type Gesture} from "./chart-viewport";
import type {Candle} from "./model";

export type ChartWorkerInput=
 | {kind:"init";canvas:OffscreenCanvas;interval:ChartInterval;symbol:string}
 | {kind:"config";size:PlotSize;palette:ChartPalette}
 | {kind:"gesture";value:Gesture};
export type ChartInfo={
  active?:Candle;selected?:Candle;
  drawing:boolean;pending:boolean;lines:number;history:boolean;count:number;zoom:number;
};
export type ChartWorkerOutput={kind:"summary";info:ChartInfo}|{kind:"fatal"}|{kind:"ready"};

const scope=self as unknown as {
  postMessage:(value:ChartWorkerOutput)=>void;
  onmessage:((ev:MessageEvent<ChartWorkerInput>)=>void)|null;
  requestAnimationFrame?:(cb:FrameRequestCallback)=>number;
};
let ctx:OffscreenCanvasRenderingContext2D|null=null;
let interval:ChartInterval="5m";
let rows:Candle[]=[],frameQueued=false;
let config:Extract<ChartWorkerInput,{kind:"config"}>|undefined;
const view=new ChartView();
function frame(){
  if(frameQueued)return;
  frameQueued=true;
  const draw=()=>{
    frameQueued=false;
    if(!ctx||!config)return;
    const plot=drawCandles(ctx,config.size,rows,interval,config.palette,view);
    scope.postMessage({kind:"summary",info:{
      active:rows.at(-1),selected:plot?.selected,
      drawing:view.drawing,pending:!!view.start,lines:view.trends.length,zoom:view.zoom,
      history:plot?.history??false,count:plot?.count??0
    }});
  };
  if(scope.requestAnimationFrame)scope.requestAnimationFrame(draw);else setTimeout(draw,16);
}
scope.onmessage=({data})=>{
  if(data.kind==="init"){
    ctx=data.canvas.getContext("2d");interval=data.interval;
    rows=candles(data.symbol,interval,120);
    if(!ctx){scope.postMessage({kind:"fatal"});return;}
    scope.postMessage({kind:"ready"});
  } else if(data.kind==="config"){
    config=data;
    frame();
  } else if(data.kind==="gesture"&&config){
    view.act(data.value,rows,config.size);frame();
  }
};
