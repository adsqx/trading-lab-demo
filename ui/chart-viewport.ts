import type { Candle } from "./model";

export type PlotSize={width:number;height:number;dpr:number;tall?:boolean};
type Anchor={time:number;price:number};
type Trend={a:Anchor;b:Anchor};
export type Gesture=
 | {action:"move"|"select";x:number;y:number}
 | {action:"pan";delta:number}
 | {action:"zoom";factor:number;x?:number}
 | {action:"step";by:number}
 | {action:"reset"|"draw"|"undo"|"clear"|"leave"|"escape"|"place"};

const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(x,hi));
export const visibleCount=(width:number,zoom:number)=>clamp(Math.round((width-80)/10/zoom),10,100);

/** All geometry uses CSS pixels; price and time anchors survive resize, zoom, and ticks. */
export function viewport(rows:readonly Candle[],size:PlotSize,zoom:number,endTime:number|undefined){
  if(!rows.length)return null;
  const n=Math.min(visibleCount(size.width,zoom),Math.max(10,rows.length));
  let end=rows.length;
  while(endTime!==undefined&&end>n&&rows[end-1].time>endTime)end--;
  const visible=rows.slice(Math.max(0,end-n),end);
  const width=size.width,height=size.height,top=15,bottom=height-62,base=height-30;
  const left=8,right=Math.max(50,width-(width<380?73:86));
  const step=(right-left)/n,origin=right-step*(visible.length-.5);
  const hi=Math.max(...visible.map(c=>Number(c.high))),lo=Math.min(...visible.map(c=>Number(c.low)));
  const pad=hi>lo?(hi-lo)*.085:Math.max(Math.abs(hi)*.00005,1e-14);
  const min=lo-pad,max=hi+pad;
  const volumeMax=Math.max(...visible.map(c=>Number(c.volume)||0));
  const x=(i:number)=>origin+i*step;
  const y=(price:number)=>top+(max-price)*(bottom-top)/(max-min||1);
  const price=(py:number)=>max-(clamp(py,top,bottom)-top)*(max-min)/(bottom-top);
  const index=(px:number)=>clamp(Math.round((px-origin)/step),0,visible.length-1);
  const volume=(v:unknown)=>volumeMax?Math.max(0,Number(v)||0)*22/volumeMax:0;
  return {visible,end,n,step,left,right,top,bottom,base,width,height,x,y,price,index,volume,max,min};
}
export type View=NonNullable<ReturnType<typeof viewport>>;
export type ViewCheckpoint = Pick<ChartView, "zoom" | "endTime" | "pinned" | "drawing" | "start" | "trends">;
export class ChartView {
  zoom=1;
  endTime?:number;
  pinned?:Anchor;
  hover?:Anchor;
  drawing=false;
  start?:Anchor;
  trends:Trend[]=[];
  private remainder=0;
  checkpoint(): ViewCheckpoint {
    const {zoom,endTime,pinned,drawing,start,trends}=this;
    return {zoom,endTime,pinned,drawing,start,trends:trends.slice()};
  }
  restore(saved: ViewCheckpoint) {
    this.zoom=saved.zoom;
    this.endTime=saved.endTime;
    this.pinned=saved.pinned;
    this.drawing=saved.drawing;
    this.start=saved.start;
    this.trends=saved.trends.slice();
  }
  snapshot(rows:readonly Candle[],size:PlotSize){
    return viewport(rows,size,this.zoom,this.endTime);
  }
  selected(g:View){
    const focus=this.hover??this.pinned;
    return focus?g.visible.find(c=>c.time===focus.time):undefined;
  }
  private place(anchor:Anchor){
    this.pinned=anchor;
    if(!this.drawing)return;
    if(!this.start){this.start=anchor;return;}
    if(this.start.time===anchor.time&&this.start.price===anchor.price)return;
    this.trends=[...this.trends.slice(-19),{a:this.start,b:anchor}];
    this.start=undefined;this.drawing=false;
  }
  act(msg:Gesture,rows:readonly Candle[],size:PlotSize){
    const g=this.snapshot(rows,size);
    if(msg.action==="reset"){
      this.zoom=1;this.endTime=this.hover=this.pinned=this.start=undefined;
      this.drawing=false;this.remainder=0;return;
    }
    if(msg.action==="leave"){this.hover=undefined;this.remainder=0;return;}
    if(msg.action==="draw"){this.drawing=!this.drawing;this.start=this.hover=undefined;return;}
    if(msg.action==="clear"||msg.action==="undo"||msg.action==="escape"){
      if(msg.action==="clear")this.trends=[];
      if(msg.action==="undo"&&!this.start)this.trends.pop();
      this.start=this.pinned=this.hover=undefined;this.drawing=false;return;
    }
    if(!g)return;
    const setEnd=(index:number,n:number)=>{
      const end=clamp(index,Math.min(rows.length,n),rows.length);
      this.endTime=end===rows.length?undefined:rows[end-1].time;
    };
    if(msg.action==="move"||msg.action==="select"){
      if(msg.x>g.right||msg.x<g.left||msg.y<g.top||msg.y>g.base){this.hover=undefined;return;}
      const point={time:g.visible[g.index(msg.x)].time,price:g.price(msg.y)};
      if(msg.action==="select"){this.hover=undefined;this.place(point);}
      else this.hover=point;
    }else if(msg.action==="pan"){
      this.remainder+=msg.delta/g.step;
      const shift=Math.trunc(this.remainder);
      this.remainder-=shift;
      if(shift)setEnd(g.end-shift,g.n);
      this.hover=undefined;
    }else if(msg.action==="zoom"){
      this.zoom=clamp(this.zoom*msg.factor,.25,5);
      const n=Math.min(visibleCount(size.width,this.zoom),Math.max(10,rows.length));
      const fromRight=msg.x===undefined?0:clamp((g.right-msg.x)/(g.right-g.left),0,1);
      setEnd(g.end+Math.round((n-g.n)*fromRight),n);
      this.hover=undefined;
    }else if(msg.action==="step"){
      const prev=this.selected(g)??g.visible.at(-1)!;
      const index=clamp(rows.findIndex(c=>c.time===prev.time)+msg.by,0,rows.length-1);
      if(index<g.end-g.n)setEnd(index+g.n,g.n);
      else if(index>=g.end)setEnd(index+1,g.n);
      this.hover=undefined;this.pinned={time:rows[index].time,price:Number(rows[index].close)};
    }else if(msg.action==="place"){
      const row=this.selected(g)??g.visible.at(-1)!;
      this.place({time:row.time,price:Number(row.close)});
    }
  }
}
