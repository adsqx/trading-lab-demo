import type { Candle } from "./model";

export const plotGeometry=(tall=false)=>({
  width:tall?480:744,height:tall?520:256,right:tall?384:660,
  baseline:tall?479:229,top:21,bottom:tall?423:190,
});
export function candleLayout(candles:readonly Candle[],tall=false) {
  const shape=plotGeometry(tall);
  const rows=candles.filter(c=>[c.open,c.close,c.high,c.low].every(v=>v!=null&&v!==""&&Number.isFinite(+v))).slice(-60);
  if(!rows.length)return null;
  const bottom=Math.min(...rows.map(c=>Number(c.low)));
  const top=Math.max(...rows.map(c=>Number(c.high)));
  // Leave some space on either edge. A flat market stays centered, not pinned to the top.
  const pad=top>bottom?(top-bottom)*0.07:Math.max(Math.abs(top)*0.00005,1e-14);
  const min=bottom-pad,max=top+pad;
  const volumeMax=Math.max(0,...rows.map(c=>Number(c.volume)||0));
  const step=(shape.right-18)/rows.length;
  const x=(i:number)=>14+(i+0.5)*step;
  const y=(value:number)=>shape.top+(max-value)*(shape.bottom-shape.top)/(max-min||1);
  const volumeHeight=(value:unknown)=>volumeMax?Math.max(0,Number(value)||0)*24/volumeMax:0;
  return {rows, min,max,x,y,step,volumeHeight,active:rows[rows.length-1]!};
}

export const exact=(value:unknown)=>value==null?"—":String(value).replace(/(\.\d*?[1-9])0+$/,"$1").replace(/\.0+$/,"").replace(".",",");
const minuteClock=new Intl.DateTimeFormat("pl-PL",{hour:"2-digit",minute:"2-digit"});
const secondClock=new Intl.DateTimeFormat("pl-PL",{hour:"2-digit",minute:"2-digit",second:"2-digit"});
export const chartClock=(ts:number,interval:string)=>(interval==="1s"||interval==="30s"?secondClock:minuteClock).format(ts);
