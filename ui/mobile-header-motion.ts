export const HEADER_MOTION_MS=180;

export function createHeaderMotion(commit:(compact:boolean)=>void) {
 let pending:Animation[]=[];
 let desired=false;
 let base=false;
 let generation=0;
 const offset=(node:HTMLElement)=> {
  const x=getComputedStyle(node).transform;
  return x==="none"?0:new DOMMatrixReadOnly(x).m42;
 };
 const clear=()=>{generation++;pending.forEach(a=>a.cancel());pending=[];};
 const snap=(compact:boolean)=>{desired=base=compact;commit(compact);clear();};
 const animate=(compact:boolean,header?:HTMLElement,panel?:HTMLElement,viewport?:HTMLElement)=>{
  if(compact===desired)return Promise.resolve();
  if(!header||!panel||!header.animate){
   snap(compact);return Promise.resolve();
  }
  const style=getComputedStyle(header);
  const expanded=Number.parseFloat(style.getPropertyValue("--mobile-header-expanded"))||76;
  const collapsed=Number.parseFloat(style.getPropertyValue("--mobile-header-collapsed"))||54;
  const travel=expanded-collapsed;
  // A nearly non-scrolling page must not clamp below the expand threshold
  // on the final height commit and immediately reverse itself.
  if(compact&&!base&&viewport&&viewport.scrollHeight-viewport.clientHeight<=travel+2)return Promise.resolve();
  if(matchMedia("(prefers-reduced-motion: reduce)").matches){
   snap(compact);return Promise.resolve();
  }
  desired=compact;
  const previous=pending.length?[offset(header),offset(panel)]:[0,0];
  clear();
  const id=generation;
  const delta=(base===compact?0:(compact?-travel:travel));
  // The old two-surface transform: the bar's controls are centered, so they
  // only move half as far as the panel. Keep layout stable until both finish.
  pending=[header,panel].map((node,i)=>node.animate(
   [{transform:"translate3d(0,"+previous[i]+"px,0)"},{transform:"translate3d(0,"+(i===0?delta/2:delta)+"px,0)"}],
   {duration:HEADER_MOTION_MS,easing:"ease-out",fill:"forwards"},
  ));
  return Promise.all(pending.map(a=>a.finished)).then(()=>{if(id===generation)snap(compact);},()=>{});
 };
 return {animate,snap,desired:()=>desired,clear};
}
