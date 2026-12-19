/** Preserve the rounded sheet edge once its leading edge meets the scrollport. */
export function dockRadius(top:number,sheetTop:number,radius=32):number {
 return Math.max(0,Math.min(radius,Math.round(top-sheetTop+radius)));
}

export function trackRoundedDock(shell:HTMLElement,panel:HTMLElement):()=>void {
 const media=matchMedia("(max-width:620px)");
 let sheet:HTMLElement|null=null, lead=0, last=-1, frame=0;
 const paint=()=>{
   const r=sheet?dockRadius(panel.scrollTop,lead):0;
   if(last!==r){last=r;panel.style.setProperty("--dock-radius",r+"px");}
 };
 const size=new ResizeObserver(()=>{
   if(sheet){lead=sheet.offsetTop;paint();}
 });
 const measure=()=>{
   frame=0;size.disconnect();
   const route=shell.dataset.route;
   sheet=media.matches&&shell.dataset.uiLayout==="obecny"&&(route==="home"||route==="markets")
     ? panel.querySelector<HTMLElement>(route==="home"?"main.content":".markets-directory-panel")
     : null;
   lead=sheet?.offsetTop??0;
   if(sheet){
     size.observe(sheet);
     const hero=sheet.previousElementSibling??panel.querySelector(".markets-scene");
     if(hero)size.observe(hero);
   }
   paint();
 };
 const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure);};
 const watch=new MutationObserver(schedule);
 watch.observe(shell,{attributes:true,attributeFilter:["data-route","data-ui-layout"]});
 media.addEventListener("change",schedule);panel.addEventListener("scroll",paint,{passive:true});
 schedule();
 return ()=>{
   watch.disconnect();size.disconnect();if(frame)cancelAnimationFrame(frame);
   media.removeEventListener("change",schedule);panel.removeEventListener("scroll",paint);
   panel.style.removeProperty("--dock-radius");
 };
}

/** Measure the static geometry on resize and route switches. Scrolling itself
 * is handled by the browser's document ScrollTimeline, not a JS scroll listener. */
export function trackDesktopOverflow(shell:HTMLElement,frame:HTMLElement,panel:HTMLElement,layer:HTMLElement):()=>void {
 const supportsDock=CSS.supports("animation-timeline","scroll(root block)")&&CSS.supports("animation-range","1px 2px");
 const media=matchMedia("(min-width:621px)");
 const nav=shell.querySelector<HTMLElement>(".topbar");
 if(!nav)return ()=>{};
 let scheduled=0;
 const set=(name:string,value:number)=>{
   const next=value+"px";
   if(frame.style.getPropertyValue(name)!==next)frame.style.setProperty(name,next);
 };
 const clear=()=>{
   frame.removeAttribute("data-native-dock");
   for(const name of ["height","travel","start","end","round","viewport-height","side-start","side-travel"])
     frame.style.removeProperty("--desktop-sheet-"+name);
   frame.style.removeProperty("--desktop-primary-height");
 };
 const measure=()=>{
   scheduled=0;
   if(!media.matches||panel.classList.contains("instrument-sheet")||!layer.getClientRects().length){
     if(frame.hasAttribute("data-native-dock"))clear();
     return;
   }
   // Keep rails in normal document coordinates. Counter-translation in a
   // scrolling animation previously started only after the hero moved.
   if(shell.dataset.route==="analytics" || shell.dataset.route==="instrument"){
     if(frame.hasAttribute("data-native-dock"))clear();
     const rails=panel.querySelectorAll<HTMLElement>(".workspace-left-rail,.analytics-context,.public-depth");
     for(const rail of rails)rail.style.removeProperty("--rail-anchor");
     const anchors=Array.from(rails,rail=>{
       const {top,height}=rail.getBoundingClientRect();
       // Do not trap controls below the fold on a short or zoomed viewport.
       const anchor=top+window.scrollY;
       return anchor+height<=innerHeight ? anchor+"px" : "auto";
     });
     rails.forEach((rail,index)=>rail.style.setProperty("--rail-anchor",anchors[index]));
     return;
   }
   if(!supportsDock || shell.dataset.route==="markets"){
     if(frame.hasAttribute("data-native-dock"))clear();
     return;
   }
   const y=window.scrollY,navHeight=nav.getBoundingClientRect().height;
   const pageStart=frame.getBoundingClientRect().top+y;
   const hero=Math.max(0,layer.getBoundingClientRect().top+y-pageStart);
   const fullHeight=Math.ceil(panel.getBoundingClientRect().height);
   const viewHeight=Math.min(fullHeight,Math.max(1,window.innerHeight-navHeight));
   const travel=fullHeight-viewHeight;
   const start=Math.max(0,pageStart-navHeight);
   const end=start+Math.max(1,travel);
   const railTravel=hero+6;
   const sideStart=Math.min(end-.5,start+railTravel);
   set("--desktop-primary-height",navHeight);
   set("--desktop-sheet-height",fullHeight);
   set("--desktop-sheet-viewport-height",viewHeight);
   set("--desktop-sheet-travel",travel);
   set("--desktop-sheet-start",start);
   set("--desktop-sheet-end",end);
   set("--desktop-sheet-round",start+hero);
   set("--desktop-sheet-side-start",sideStart);
   set("--desktop-sheet-side-travel",Math.max(0,start+travel-sideStart));
   if(!frame.hasAttribute("data-native-dock"))frame.setAttribute("data-native-dock","");
 };
 const schedule=()=>{if(!scheduled)scheduled=requestAnimationFrame(measure);};
 const resized=new ResizeObserver(schedule);
 resized.observe(nav);resized.observe(panel);
 const watch=new MutationObserver(schedule);
 watch.observe(shell,{attributes:true,attributeFilter:["data-route","data-ui-layout","data-layout-surface","data-desktop-width","data-left-rail"]});
 media.addEventListener("change",schedule);window.addEventListener("resize",schedule);
 schedule();
 return ()=>{
   watch.disconnect();resized.disconnect();if(scheduled)cancelAnimationFrame(scheduled);
   media.removeEventListener("change",schedule);window.removeEventListener("resize",schedule);
   clear();
 };
}
