import { onCleanup, onMount } from "solid-js";
import { createSolidStore } from "@adsq/solid-signal-store";

/** Shared native scroll-snap controller. Geometry is read only after resize or
 * explicit navigation. IntersectionObserver tracks where touch momentum settles. */
export function createSnapNavigation(id:string,count:()=>number){
  const box=createSolidStore<{selected:number}>({selected:0},"card-rail-"+id);
  const s=box.store;
  let track!:HTMLUListElement;
  let observer:IntersectionObserver|undefined;
  let resize:ResizeObserver|undefined;
  let children:MutationObserver|undefined;

  const select=(index:number)=>{
    const bounded=Math.min(count()-1,Math.max(0,index));
    const first=track?.children[0] as HTMLElement|undefined;
    const target=track?.children[bounded] as HTMLElement|undefined;
    if(!first||!target)return;
    const instant=matchMedia("(prefers-reduced-motion: reduce)").matches;
    if(!observer) s.$draft.selected=bounded;
    track.scrollTo({left:target.offsetLeft-first.offsetLeft,behavior:instant?"instant":"smooth"});
  };
  const wire=(width:number)=>{
    observer?.disconnect();
    observer=undefined;
    if(typeof IntersectionObserver==="undefined"||width<1)return;
    observer=new IntersectionObserver(entries=>{
      const visible=entries.filter(item=>item.isIntersecting).sort((a,b)=>a.boundingClientRect.left-b.boundingClientRect.left);
      const next=visible[0]?.target.getAttribute("data-rail-probe");
      if(next!=null)s.$draft.selected=Number(next);
    },{root:track,rootMargin:"0px -"+Math.max(0,width-44)+"px 0px 0px"});
    track.querySelectorAll("[data-rail-probe]").forEach(node=>observer?.observe(node));
  };
  onMount(()=>{
    wire(track.clientWidth);
    if(typeof ResizeObserver!=="undefined"){
      resize=new ResizeObserver(()=>wire(track.clientWidth));
      resize.observe(track);
    }
    if(typeof MutationObserver!=="undefined"){
      children=new MutationObserver(()=>{
        track.scrollTo({left:0,behavior:"instant"});
        s.$draft.selected=0;
        wire(track.clientWidth);
      });
      children.observe(track,{childList:true});
    }
  });
  onCleanup(()=>{children?.disconnect();resize?.disconnect();observer?.disconnect();box.destroy();});
  const onKey=(event:KeyboardEvent)=>{
    if(event.target!==track||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    const next=event.key==="ArrowRight"?s.selected()+1:event.key==="ArrowLeft"?s.selected()-1:
      event.key==="Home"?0:event.key==="End"?count()-1:null;
    if(next!==null){event.preventDefault();select(next);}
  };

  return {ref:(el:HTMLUListElement)=>{track=el;},selected:()=>s.selected(),select,onKey};
}
