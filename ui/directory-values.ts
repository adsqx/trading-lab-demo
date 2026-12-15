/** Preserve exchange precision, including small prices which round to zero at ten places. */
function decimal(value:string,minimumPlaces=0) {
  const [whole,fraction=""]=value.split(".");
  const digits=fraction.replace(/0+$/,"").padEnd(minimumPlaces,"0");
  const groups=whole.replace(/\B(?=(\d{3})+(?!\d))/g,"\u202f");
  return digits?groups+","+digits:groups;
}
export function directoryPrice(value?:string) {
  return value&&/^\d+(?:\.\d+)?$/.test(value)&&Number(value)>0?decimal(value):"—";
}
export function dailyMove(value?:string) {
  if(!value||! /^-?\d+(?:\.\d+)?$/.test(value))return "—";
  const n=Number(value);
  return (n<0?"−":n>0?"+":"")+decimal(value.replace(/^-/,""),2)+"%";
}
