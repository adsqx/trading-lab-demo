import {chartClock,exact} from "./chart-layout";
import {format,type Candle} from "./model";
import type {ChartInterval} from "./market-stream";
import {ChartView,type PlotSize} from "./chart-viewport";
export type {PlotSize} from "./chart-viewport";
export type ChartPalette={muted:string;accent:string;negative:string;positive:string;rail:string;border:string;ink:string};
type Context=CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function drawCandles(ctx:Context,size:PlotSize,rows:Candle[],interval:ChartInterval,p:ChartPalette,view:ChartView) {
  const {width,height,dpr}=size;
  if(width<110||height<100)return;
  // Bound backing storage without changing CSS-pixel gesture geometry.
  const scale=Math.min(dpr,4096/width,4096/height,Math.sqrt(8_388_608/(width*height)));
  const w=Math.max(1,Math.floor(width*scale)),h=Math.max(1,Math.floor(height*scale));
  if(ctx.canvas.width!==w)ctx.canvas.width=w;
  if(ctx.canvas.height!==h)ctx.canvas.height=h;
  ctx.setTransform(w/width,0,0,h/height,0,0);ctx.clearRect(0,0,width,height);
  const g=view.snapshot(rows,size);
  if(!g)return;
  const line=(x:number,y:number,x2:number,y2:number)=>{ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke();};
  const pill=(x:number,y:number,w:number,h:number)=>{
    ctx.beginPath();
    if(typeof ctx.roundRect==="function")ctx.roundRect(x,y,w,h,4);
    else ctx.rect(x,y,w,h);
    ctx.fill();
  };
  const dot=(x:number,y:number,r:number)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();};
  const font="11px ui-monospace, monospace";
  const axis=g.right+7,room=width-axis-3;
  const axisLabel=(y:number,label:string,fill:string)=>{
    const yy=Math.max(g.top,Math.min(g.bottom,y));
    ctx.fillStyle=fill; pill(axis-4,yy-10,room+5,20);
    ctx.textAlign="left";ctx.font="bold "+font;ctx.fillStyle=p.rail;ctx.fillText(label,axis,yy+4,room-3);
  };
  const decimals=Math.max(2,Math.min(16,Math.ceil(-Math.log10((g.max-g.min)/4))+2));
  ctx.font=font;ctx.textAlign="left";ctx.lineWidth=1;
  ctx.fillStyle=p.muted;ctx.strokeStyle=p.border;
  for(let i=0;i<5;i++){
    const y=g.top+i*(g.bottom-g.top)/4;
    line(g.left,y,g.right,y);
    ctx.fillText(format(g.max-(g.max-g.min)*i/4,decimals),axis,y+4,room);
  }
  line(g.left,g.base,g.right,g.base);
  const candleWidth=Math.min(24,Math.max(1,g.step*.67));
  g.visible.forEach((c,i)=>{
    const x=g.x(i),o=g.y(Number(c.open)),close=g.y(Number(c.close)),v=g.volume(c.volume);
    ctx.strokeStyle=ctx.fillStyle=Number(c.close)>=Number(c.open)?p.positive:p.negative;
    line(x,g.y(Number(c.high)),x,g.y(Number(c.low)));
    // A flat bar is a centered tick, never an inflated price movement.
    const body=Math.max(1.5,Math.abs(o-close));
    ctx.fillRect(x-candleWidth/2,(o+close-body)/2,candleWidth,body);
    ctx.globalAlpha=.35;ctx.fillRect(x-candleWidth/2,g.base-v,candleWidth,v);ctx.globalAlpha=1;
  });
  const last=g.visible.at(-1)!;
  const lastY=g.y(Number(last.close)),current=g.end===rows.length;
  const lastColor=current?(Number(last.close)>=Number(last.open)?p.positive:p.negative):p.muted;
  ctx.strokeStyle=lastColor;ctx.globalAlpha=.5;ctx.setLineDash([3,5]);line(g.left,lastY,g.right,lastY);
  ctx.setLineDash([]);ctx.globalAlpha=1;axisLabel(lastY,exact(last.close),lastColor);
  ctx.fillStyle=p.muted;ctx.font=font;
  const labels=Math.min(g.visible.length,Math.max(2,Math.floor((g.right-g.left)/80)));
  for(let i=0;i<labels;i++){
    const index=Math.round((g.visible.length-1)*i/Math.max(1,labels-1));
    const x=Math.max(g.left+30,Math.min(g.right-30,g.x(index)));
    ctx.textAlign="center";ctx.fillText(chartClock(g.visible[index].time,interval),x,height-10);
  }
  ctx.save();ctx.beginPath();ctx.rect(g.left,0,g.right-g.left,g.base);ctx.clip();
  const pointX=(time:number)=>{
    const idx=g.visible.findIndex(c=>c.time===time);
    if(idx!==-1)return g.x(idx);
    const stepMs=({"1s":1000,"30s":30000,"1m":60000,"5m":300000,"15m":900000})[interval];
    const ref=time<g.visible[0].time?0:g.visible.length-1;
    return g.x(ref)+(time-g.visible[ref].time)*g.step/stepMs;
  };
  ctx.lineWidth=1.8;ctx.strokeStyle=ctx.fillStyle=p.accent;
  for(const {a,b} of view.trends){
    line(pointX(a.time),g.y(a.price),pointX(b.time),g.y(b.price));
    dot(pointX(a.time),g.y(a.price),3);dot(pointX(b.time),g.y(b.price),3);
  }
  if(view.start){
    const x=pointX(view.start.time),y=g.y(view.start.price);
    dot(x,y,4);
    if(view.hover){ctx.setLineDash([4,3]);line(x,y,pointX(view.hover.time),g.y(view.hover.price));}
  }
  ctx.restore();
  const selected=view.selected(g);
  if(selected){
    const x=pointX(selected.time),y=g.y(Number(selected.close));
    ctx.strokeStyle=ctx.fillStyle=p.ink;
    ctx.setLineDash([3,3]);line(x,g.top,x,g.base);line(g.left,y,g.right,y);ctx.setLineDash([]);
    dot(x,y,3.5);
    ctx.fillStyle=p.ink;
    const labelX=Math.max(g.left+34,Math.min(g.right-34,x));
    pill(labelX-34,height-25,68,22);ctx.fillStyle=p.rail;ctx.textAlign="center";
    ctx.fillText(chartClock(selected.time,interval),labelX,height-10);
    axisLabel(y,exact(selected.close),p.ink);
  }
  return {selected,count:g.visible.length,history:!current};
}
