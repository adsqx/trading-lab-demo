export const HEADER_MOTION_MS=180;

export function createHeaderMotion(commit:(compact:boolean)=>void) {
 let pending:Animation[]=[];
 let moving:HTMLElement|undefined;
 let desired=false;
 let base=false;
 let generation=0;
 const offset=(node:HTMLElement)=> {
  const x=getComputedStyle(node).transform;
  return x==="none"?0:new DOMMatrixReadOnly(x).m42;
 };
 const clear=()=>{generation++;pending.forEach(a=>a.cancel());pending=[];moving?.removeAttribute("data-header-moving");moving=undefined;};
 const snap=(compact:boolean)=>{desired=base=compact;commit(compact);clear();};
 const animate=(compact:boolean,header?:HTMLElement,panel?:HTMLElement)=>{
  if(compact===desired)return Promise.resolve();
  if(!header||!panel||!header.animate||matchMedia("(prefers-reduced-motion: reduce)").matches){
   snap(compact);return Promise.resolve();
  }
  desired=compact;
  const previous=pending.length?[offset(header),offset(panel)]:[0,0];
  const style=getComputedStyle(header);
  const expanded=Number.parseFloat(style.getPropertyValue("--mobile-header-expanded"))||100;
  const collapsed=Number.parseFloat(style.getPropertyValue("--mobile-header-collapsed"))||50;
  const travel=expanded-collapsed;
  clear();
  const id=generation;
  moving=header;
  moving.setAttribute("data-header-moving","");
  const delta=(base===compact?0:(compact?-travel:travel));
  pending=[header,panel].map((node,i)=>node.animate(
   [{transform:`translate3d(0,${previous[i]}px,0)`},{transform:`translate3d(0,${delta}px,0)`}],
   {duration:HEADER_MOTION_MS,easing:"ease-out",fill:"forwards"},
  ));
  return Promise.all(pending.map(a=>a.finished)).then(()=>{if(id===generation)snap(compact);},()=>{});
 };
 return {animate,snap,desired:()=>desired,clear};
}
