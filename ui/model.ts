export type Value = string | number | null;
export type Level = {price:Value;quantity:Value};
export type Candle = {time:number;open:Value;high:Value;low:Value;close:Value;volume:Value};
const numberFormats=new Map<number,Intl.NumberFormat>();
function numberFormat(digits:number){
  let format=numberFormats.get(digits);
  if(!format){format=new Intl.NumberFormat("pl-PL",{maximumFractionDigits:digits});numberFormats.set(digits,format);}
  return format;
}
export const format=(raw:Value|undefined, digits=2)=> raw == null || raw==="" || !Number.isFinite(Number(raw)) ? "—":numberFormat(digits).format(Number(raw));
export const tone=(v:Value|undefined)=>v==null?"":Number(v)>0?"positive":Number(v)<0?"negative":"";
