/** Run only AFTER the uninstrumented matched trial, with prebuilt fixture pages. */
import {preview} from "vite";
import {chromium} from "@playwright/test";
import {writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import assert from "node:assert/strict";
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox"]});
const results=[];
try{
 for(const mode of ["incumbent","auto"]){
  const outDir=resolve("dist/markets-measured-bench/pages/"+mode);
  const srv=await preview({root:process.cwd(),configFile:resolve("vite.config.ts"),logLevel:"error",build:{outDir},preview:{host:"127.0.0.1",port:4615,strictPort:true}});
  try{for(const phone of [false,true]){
   const c=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1366,height:850},isMobile:phone,hasTouch:phone});
   try{
    await c.route("**/*",route=>{const r=route.request(),u=new URL(r.url());if(r.method()!=="GET"||u.origin!=="http://127.0.0.1:4615"||u.pathname.startsWith("/api/"))return route.abort();return route.continue();});
    await c.routeWebSocket("**/*",ws=>ws.onMessage(()=>{}));
    await c.addInitScript(()=>{
     window.__N=574;
     const reset=()=>({rowRO:{batches:0,entries:0,ms:0},others:{batches:0,entries:0,ms:0},rect:{calls:0,row:0,ms:0}});
     window.__profile=reset();window.__resetProf=()=>window.__profile=reset();
     const RO=window.ResizeObserver;
     window.ResizeObserver=class extends RO{
      constructor(cb){super((entries,obs)=>{
        const stats=window.__profile[entries[0]?.target.matches(".public-market-row")?"rowRO":"others"];
        const t=performance.now();try{return cb(entries,obs);}finally{stats.entries+=entries.length;stats.batches++;stats.ms+=performance.now()-t;}
      });}
     };
     const fn=Element.prototype.getBoundingClientRect;
     Element.prototype.getBoundingClientRect=function(){
       const p=window.__profile.rect,t=performance.now();try{return fn.call(this);}finally{p.calls++;if(this.matches(".public-market-row,.directory-link"))p.row++;p.ms+=performance.now()-t;}
     };
    });
    const page=await c.newPage();await page.goto("http://127.0.0.1:4615/rynki"+(mode==="auto"?"?market-scroll=auto":""));await page.waitForSelector(".public-market-row");
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const row={mode,phone};row.performance=await page.evaluate(async phone=>{
     const root=phone?document.querySelector(".workspace-scroll"):document.scrollingElement,limit=root.scrollHeight-root.clientHeight;
     const r=()=>new Promise(resolve=>requestAnimationFrame(resolve)),fractions=[0,.25,.1,.55,.88,.91,.35,0];window.__resetProf();
     const started=performance.now();
     for(let i=0;i<40;i++){const p=i/39*7,j=Math.floor(p);if(i%5===0)window.__tick(1+i/5);root.scrollTop=(fractions[j]+((fractions[j+1]??fractions[j])-fractions[j])*(p-j))*limit;await r();}
     await r();await r();return {...structuredClone(window.__profile),wallMs:performance.now()-started};
    },phone);
    if(mode==="auto"){row.switching=await page.evaluate(async phone=>{
     const root=phone?document.querySelector(".workspace-scroll"):document.scrollingElement,ul=document.querySelector(".markets-list");
     const r=()=>new Promise(resolve=>requestAnimationFrame(resolve));root.scrollTop=(root.scrollHeight-root.clientHeight)*.45;
     for(let i=0;i<30;i++)await r();const anchorBound=phone?root.getBoundingClientRect().top:Math.max(0,document.querySelector(".topbar").getBoundingClientRect().bottom);
     const rows=[...ul.querySelectorAll(".public-market-row")], under=rows.find(el=>el.getBoundingClientRect().top>anchorBound+10),
       above=rows.filter(el=>el.getBoundingClientRect().bottom<anchorBound-1).at(-1);
     if(!under||!above)throw Error("no anchor fixture");
     const before=under.getBoundingClientRect().top,id=under.getAttribute("aria-posinset"),bad=above.getAttribute("aria-posinset"),start=ul.dataset.windowKind;
     const css=document.createElement("style");css.textContent='.public-market-row[aria-posinset="'+bad+'"] > a{min-height:145px!important}';document.head.append(css);
     for(let i=0;i<8;i++)await r();
     const current=()=>ul.querySelector('[aria-posinset="'+id+'"]'),middle=ul.dataset.windowKind;
     const expanded=current()?.getBoundingClientRect().top,identity=current()===under;
     css.remove();for(let i=0;i<8;i++)await r();
     return {id,bad,before,expanded,restored:current()?.getBoundingClientRect().top,identity,kind:[start,middle,ul.dataset.windowKind]};
    },phone);
     const x=row.switching;row.switchingOK=x.identity&&x.kind.join(",")==="uniform,measured,uniform"&&Math.abs(x.before-x.expanded)<=1&&Math.abs(x.before-x.restored)<=1;
    }
    results.push(row);console.log(JSON.stringify(row));
   }finally{await c.close();}
  }}finally{await new Promise(r=>srv.httpServer.close(r));}
 }
}finally{await browser.close();await writeFile("dist/markets-measured-bench/auto-check.json",JSON.stringify(results,null,2));}
assert.ok(results.length===4&&results.every(r=>r.switchingOK!==false));
