import {build,preview} from "vite";
import {chromium} from "@playwright/test";
import {access,mkdir,writeFile,readFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {resolve} from "node:path";
import {createHash} from "node:crypto";
const designs=(process.env.ARMS??"incumbent,shared").split(",");
const reportName=process.env.OUT??"directory-stages";
const cases=(process.env.CASES??"120:d:uniform,120:m:uniform,574:d:uniform,574:m:uniform,1000:d:variable,1000:m:variable").split(",").map(key=>{
  const [size,device,style]=key.split(":"); return {count:Number(size),phone:device==="m",variable:style==="variable",key};
});
const out={base:"341200aa013f6af580d16d0a2af1251ce33a08c7",results:[],complete:false};
if(process.env.RESUME==='1')Object.assign(out,JSON.parse(await readFile('dist/markets-measured-bench/'+reportName+'-partial.json','utf8')));
const parent=resolve(process.env.PUBLIC_BENCH_BASE??"../app-base");
// Both arms run the unchanged host and row template, with native fixed-pitch behavior; unknown-height work is a separate draft.
// These transforms exist only in the isolated benchmark builds, never in the app.
const fixture=()=>({
 name:'isolated-markets-fixture',enforce:'pre',transform(src,id){
  if(id.endsWith('/ui/simulator.ts')){
   const before='export const catalog:', after='contractType:"PERPETUAL"\n})));';
   if(!src.includes(before)||!src.includes(after))throw Error('Simulator shape changed');
   return 'import {createSignal as benchSignal} from "solid-js";\n'+src.replace(before,`const count=(globalThis as any).__N || 120;
    assets.push(...Array.from({length:Math.max(0,Math.ceil(count/2)-assets.length)},(_,i)=>'QV'+i));
    `+before).replace(after,'contractType:"PERPETUAL"\n}))).slice(0,count);')+`
    const [frame,tick]=benchSignal(0);
    (globalThis as any).__tick=tick;
    const get=quotes.get.bind(quotes);
    quotes.get=(key:string)=>{const q=get(key);return q?{...q,price:(Number(q.price)+frame()*.001).toFixed(8)}:q;};`;
  }

 }
});
const servers=new Map();
let browser;
const settle=ms=>new Promise(r=>setTimeout(r,ms));
try{
  for(const mode of designs){
    const outDir=resolve("dist/markets-measured-bench/pages/"+mode);
    const root=mode==="incumbent"?parent:process.cwd();
    const configFile=resolve(root,"vite.config.ts");
    if (!process.env.NO_BUILD && (!process.env.BUILD_ONLY_ARM || mode===process.env.BUILD_ONLY_ARM || !await access(resolve(outDir,"index.html")).then(()=>true,()=>false))) await build({root,configFile,logLevel:"error",plugins:[fixture()],build:{outDir,emptyOutDir:true}});
    const previewServer=await preview({root,configFile,logLevel:"error",build:{outDir},preview:{host:"127.0.0.1",port:4270+servers.size,strictPort:true}});
    servers.set(mode,[previewServer,"http://127.0.0.1:"+(4270+servers.size)]);
  }
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
  out.browser=browser.version();
  const system=await browser.newBrowserCDPSession();
  const cpus=()=>system.send("SystemInfo.getProcessInfo");
  const count=x=>x.processInfo.filter(p=>p.type.toLowerCase()==="renderer");
  const rendererPss=async(snapshot)=>{
    const bytes=await Promise.all(count(snapshot).map(async p=>{
      try{const t=await readFile('/proc/'+p.id+'/smaps_rollup','utf8');return Number(/^Pss:\s+(\d+)/m.exec(t)?.[1])||null;}catch{return null;}
    }));return bytes.length&&bytes.every(x=>x!=null)?bytes.reduce((a,b)=>a+b,0):null;
  };
  const previousAssets=out.assetSHA256;
  out.assetSHA256={};
  for(const mode of designs){const root=resolve("dist/markets-measured-bench/pages/"+mode);
    const html=await readFile(root+"/index.html","utf8");
    out.assetSHA256[mode]={};
    for(const [,asset] of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g))out.assetSHA256[mode][asset]=createHash("sha256").update(await readFile(root+asset)).digest('hex');
  }
  const elapsed=(a,b)=>{const prev=new Map(count(a).map(p=>[p.id,p.cpuTime]));return count(b).reduce((sum,p)=>sum+(prev.has(p.id)?p.cpuTime-prev.get(p.id):0),0)*1000;};
  if(previousAssets)assert.deepEqual(out.assetSHA256,previousAssets,"cannot mix two builds");
  for(let i=0;i<Number(process.env.REPEATS??3);i++)for(const test of cases)for(const mode of (i%2?[...designs].reverse():designs)){
    const {count:n,phone,variable,key}=test;
    if(out.results.some(r=>r.i===i&&r.key===key&&r.mode===mode))continue;console.log("start",mode,key,i+1);
    const origin=servers.get(mode)[1];
    const ctx=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1366,height:850},isMobile:phone,hasTouch:phone});
    try{
      await ctx.addInitScript(({n,variable})=>{globalThis.__N=n;
       document.addEventListener('DOMContentLoaded',()=>{if(variable){const style=document.createElement('style');style.textContent='.public-market-row:is([aria-posinset$="5"],[aria-posinset$="0"]) > a{min-height:118px!important}' ;document.head.append(style);}});
      },{n,variable});
      const writes=[];
      await ctx.route("**/*",route=>{
        const req=route.request(),u=new URL(req.url());
        if(req.method()!=="GET")writes.push(req.method()+u.pathname);
        if(u.origin!==origin||req.method()!=="GET"||u.pathname.startsWith("/api/"))return route.abort();
        return route.continue();
      });
      await ctx.routeWebSocket("**/*",ws=>{ws.onMessage(()=>{});});
      const page=await ctx.newPage(),errors=[];
      page.on("pageerror",e=>{errors.push(String(e));console.error(e);});
      page.on("console",m=>{if(m.type()==="error")console.error(m.text());});
      page.on("response",r=>{if(r.status()>=400)console.error(r.status(),r.url());});
      page.setDefaultTimeout(7500);const nav=async()=>{
        await page.goto(origin+"/rynki"+(mode==="ordered"?"?market-scroll=pool":mode==="auto"?"?market-scroll=auto":""),{waitUntil:"domcontentloaded"});
        await page.waitForSelector(".public-market-row",{timeout:10000}).catch(async e=>{console.error(origin, page.url(), (await page.locator("body").textContent())?.slice(0,200),errors);throw e;});
        return page.evaluate(async()=>{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return {
          ms:performance.now(),
          count:Number(document.querySelector(".directory-count small").textContent),
          mounted:document.querySelectorAll(".public-market-row").length,

        };});
      };
      const cold=await nav(),warm=await nav(),cdp=await ctx.newCDPSession(page);
      assert.equal(cold.count,n);assert.equal(warm.count,n);
      const stress=!!process.env.FOCUS_STRESS&&mode!=="incumbent";

      await cdp.send("Performance.enable");
      const before=await cdp.send("Performance.getMetrics"),c1=await cpus();
      const heap0=await cdp.send("Runtime.getHeapUsage");
      const trace=await page.evaluate(({phone,n})=> {
        const owner=phone?document.querySelector(".workspace-scroll"):document.scrollingElement;
        const r=()=>new Promise(resolve=>requestAnimationFrame(resolve));
        const max=owner.scrollHeight-owner.clientHeight;
        // Exact same absolute pixel paths on both engines. Deepest keyboard /
        // wheel reach is separately verified at each engine's true list end.
        const end=Math.min(max,n*(phone?65:71)*.91);
        const y=[0,end*.25,end*.1,end*.55,end*.88,end,.35*end,0];
        return (async()=>{
          const intervals=[];let prev=await r();
          for(let i=0;i<40;i++){
            const q=i/39*(y.length-1),b=Math.floor(q),f=q-b;
            if(i%5===0)window.__tick(1+(i/5));
            owner.scrollTop=y[b]+f*((y[b+1]??y[b])-y[b]);
            const t=await r();intervals.push(t-prev);prev=t;
          }
          await r();await r();
          return {intervals,max,quoteBatches:8,mounted:document.querySelectorAll(".public-market-row").length};
        })();
      },{phone,n});
      const after=await cdp.send("Performance.getMetrics"),c2=await cpus();
      const pssEndKiB=await rendererPss(c2);
      const heapEnd=(await cdp.send("Runtime.getHeapUsage")).usedSize;
      const b=new Map(before.metrics.map(x=>[x.name,x.value]));
      const durations=Object.fromEntries(after.metrics.filter(x=>["LayoutDuration","ScriptDuration","TaskDuration","RecalcStyleDuration"].includes(x.name)).map(x=>[x.name,(x.value-b.get(x.name))*1000]));
      const integrity=await page.evaluate(async phone=>{
        const owner=phone?document.querySelector(".workspace-scroll"):document.scrollingElement;
        const r=()=>new Promise(resolve=>requestAnimationFrame(resolve));
        let overlap=0,gap=0,clipped=0,peak=0,ordered=0,documentTop=0,workspaceTop=0;
        for(const t of [0,.16,.48,.74,.98,.15]){
          owner.scrollTop=t*(owner.scrollHeight-owner.clientHeight);await r();await r();await r();
          const rows=[...document.querySelectorAll(".public-market-row")];
          peak=Math.max(peak,rows.length);
          for(let i=0;i<rows.length;i++){
            const row=rows[i],id=Number(row.getAttribute("aria-posinset"));
            const b=row.getBoundingClientRect(),a=row.querySelector("a").getBoundingClientRect();
            clipped=Math.max(clipped,a.bottom-b.bottom);
            const next=rows[i+1];
            if(next){
              const j=Number(next.getAttribute("aria-posinset"));
              if(j<=id)ordered++;
              if(j===id+1){
                const realized=next.getBoundingClientRect().top-b.bottom;
                overlap=Math.max(overlap,-realized);
                gap=Math.max(gap,realized);
              }
            }
          }
        }
        documentTop=document.scrollingElement.scrollTop;
        workspaceTop=document.querySelector(".workspace-scroll").scrollTop;
        return {overlap,gap,clipped,peak,ordered,documentTop,workspaceTop,kind:document.querySelector(".markets-list")?.getAttribute("data-window-kind")};
      },phone);
      if(mode==="auto" && n>240)assert.equal(integrity.kind,variable?"measured":"uniform");
      assert.equal(integrity.ordered,0);
      assert.equal(phone?integrity.documentTop:integrity.workspaceTop,0);
      assert.ok(phone?integrity.workspaceTop>0:integrity.documentTop>0);
      if(!variable){
        assert.ok(integrity.clipped<=1.5,JSON.stringify(integrity));
        assert.ok(integrity.overlap<=1.5,JSON.stringify(integrity));
      }
      await page.evaluate(phone=>{const el=phone?document.querySelector(".workspace-scroll"):document.scrollingElement;el.scrollTop=el.scrollHeight;},phone);
      const timing={heapStart:heap0.usedSize,heapEnd,pssEndKiB,i,key,phone,variable,n,mode,cold,warm,trace,durations,rendererMs:elapsed(c1,c2),integrity,keyboardPassed:false};
      out.results.push(timing); // preserve pre-keyboard performance even if a later functional assertion fails
      const tail=page.locator(".public-market-row").last();
      await page.waitForFunction(count=>document.querySelector(".public-market-row:last-child")?.getAttribute("aria-posinset")===String(count),n);
      const last=await tail.locator("a.directory-link").getAttribute("href");
      await tail.locator("a.directory-link").focus();
      for(let repeat=0;repeat<(stress?8:1);repeat++){
        await page.keyboard.press("End");
        await page.waitForFunction(count=>document.activeElement?.closest("li")?.getAttribute("aria-posinset")===String(count),n);
        if (!stress) {
          await page.keyboard.press("Home");
          await page.waitForFunction(()=>document.activeElement?.closest("li")?.getAttribute("aria-posinset")==="1");
          await page.keyboard.press("ArrowDown");
        } else {
          await page.evaluate(()=>{
            let link=document.activeElement;
            link.dispatchEvent(new KeyboardEvent("keydown",{key:"Home",bubbles:true,cancelable:true}));
            link=document.activeElement;
            link.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowDown",bubbles:true,cancelable:true}));
          });
        }
        await page.waitForFunction(()=>document.activeElement?.closest("li")?.getAttribute("aria-posinset")==="2",null,{timeout:5000});
      }
      await page.keyboard.press("PageDown");await page.waitForFunction(()=>Number(document.activeElement?.closest("li")?.getAttribute("aria-posinset"))>2);
      const pageDown=await page.locator("a.directory-link:focus").evaluate(a=>Number(a.closest("li").getAttribute("aria-posinset")));
      await page.keyboard.press("PageUp");await page.waitForFunction(down=>Number(document.activeElement?.closest("li")?.getAttribute("aria-posinset"))<down,pageDown);
      await page.keyboard.press("End");await page.waitForFunction(count=>document.activeElement?.closest("li")?.getAttribute("aria-posinset")===String(count),n);
      await page.keyboard.press("Enter");await page.waitForURL(/\/rynki\/.+/);
      await page.goBack({waitUntil:"commit"});await page.waitForURL(/\/rynki(?:\?market-scroll=(?:pool|measured|auto))?$/);
      await page.waitForFunction(href=>document.activeElement?.getAttribute("href")===href,last);
      const restored=await page.locator("a.directory-link:focus").evaluate(a=>{
        const r=a.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1;
      });
      assert.equal(restored,true);
      await page.locator("#public-market-search").fill("ETHUSDT");
      await page.waitForFunction(()=>document.querySelectorAll(".public-market-row").length===1);
      await page.locator("#public-market-search").fill("");
      await page.waitForFunction(count=>Number(document.querySelector(".directory-count small")?.textContent)===count,n);
      assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
      Object.assign(timing,{last,restored,keyboardPassed:true});
      await writeFile("dist/markets-measured-bench/"+reportName+"-partial.json",JSON.stringify(out));
      console.log(mode,key,i+1,trace.intervals.length,integrity.peak,integrity.clipped);
    }catch(error){
      (out.failures??=[]).push({i,key,mode,error:String(error).slice(0,320)});
      await writeFile("dist/markets-measured-bench/"+reportName+"-partial.json",JSON.stringify(out));
      console.error("CASE FAILURE",i,key,mode,error);
    }finally{await ctx.close();}
    await settle(30);
  }
  out.complete=true;
}finally{
  await browser?.close();
  for(const [server] of servers.values())await new Promise(r=>server.httpServer.close(r));
  await mkdir("dist/markets-measured-bench",{recursive:true});
  await writeFile("dist/markets-measured-bench/"+reportName+".json",JSON.stringify(out,null,2));
}

if(out.failures?.length)process.exitCode=1;
