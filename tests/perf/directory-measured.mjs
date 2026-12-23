import {build,preview} from "vite";
import {chromium} from "@playwright/test";
import {mkdir,writeFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {resolve} from "node:path";
const designs=["incumbent","adaptive"];
const cases=(process.env.CASES??"120:d:uniform,120:m:uniform,574:d:uniform,574:d:variable,1000:d:uniform,1000:d:variable").split(",").map(key=>{
  const [size,device,style]=key.split(":"); return {count:Number(size),phone:device==="m",variable:style==="variable",key};
});
const out={base:"341200aa013f6af580d16d0a2af1251ce33a08c7",results:[],complete:false};
const parent=resolve(process.env.PUBLIC_BENCH_BASE??"../trading-lab-directory-reference");
const fixture=(test,mode)=>({
  name:"isolated-markets-fixture",enforce:"pre",
  transform(src,id){
    if(id.endsWith("/ui/simulator.ts")&&test.count!==120){
      return src.replace('export const catalog:', 'assets.push(...Array.from({length:Math.ceil('+test.count+'/2)-assets.length},(_,i)=>"QV"+i));\nexport const catalog:')
       .replace('contractType:"PERPETUAL"\n})));','contractType:"PERPETUAL"\n}))).slice(0,'+test.count+');');
    }
    if(id.endsWith("/ui/market-directory.css")&&test.variable) {
      const selector=Array.from({length:Math.floor(test.count/5)},(_,i)=>'.public-market-row[aria-posinset="'+(5+i*5)+'"] > a').join(",");
      return src+"\n"+selector+" { min-height:118px !important; }\n";
    }
  },
});
const servers=new Map();
let browser;
const settle=ms=>new Promise(r=>setTimeout(r,ms));
try{
  for(const test of cases)for(const mode of designs){
    const outDir=resolve("dist/markets-measured-bench/pages/"+test.key.replaceAll(":","-")+"-"+mode);
    const root=mode==="incumbent"?parent:process.cwd();
    const configFile=resolve(root,"vite.config.ts");
    if (!process.env.NO_BUILD) await build({root,configFile,logLevel:"error",plugins:[fixture(test,mode)],build:{outDir,emptyOutDir:true}});
    const previewServer=await preview({root,configFile,logLevel:"error",build:{outDir},preview:{host:"127.0.0.1",port:4270+servers.size,strictPort:true}});
    servers.set(test.key+"-"+mode,[previewServer,"http://127.0.0.1:"+(4270+servers.size)]);
  }
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
  out.browser=browser.version();
  const system=await browser.newBrowserCDPSession();
  const cpus=()=>system.send("SystemInfo.getProcessInfo");
  const count=x=>x.processInfo.filter(p=>p.type.toLowerCase()==="renderer");
  const elapsed=(a,b)=>{const prev=new Map(count(a).map(p=>[p.id,p.cpuTime]));return count(b).reduce((sum,p)=>sum+(prev.has(p.id)?p.cpuTime-prev.get(p.id):0),0)*1000;};
  for(let i=0;i<Number(process.env.REPEATS??3);i++)for(const test of cases)for(const mode of (i%2?[...designs].reverse():designs)){
    const {count:n,phone,variable,key}=test;
    console.log("start",mode,key,i+1);
    const origin=servers.get(key+"-"+mode)[1];
    const ctx=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1366,height:850},isMobile:phone,hasTouch:phone});
    try{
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
      const nav=async()=>{
        await page.goto(origin+"/rynki"+(mode==="adaptive"&&n>240&&!phone&&!process.env.NO_OPTIN?"?market-scroll=measured":""),{waitUntil:"domcontentloaded"});
        await page.waitForSelector(".public-market-row",{timeout:10000}).catch(async e=>{console.error(origin, page.url(), (await page.locator("body").textContent())?.slice(0,200),errors);throw e;});
        return page.evaluate(async()=>{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return {
          ms:performance.now(),
          count:Number(document.querySelector(".directory-count small").textContent),
          mounted:document.querySelectorAll(".public-market-row").length,
          measured:!!document.querySelector(".markets-list[data-measured]"),
        };});
      };
      const cold=await nav(),warm=await nav(),cdp=await ctx.newCDPSession(page);
      assert.equal(cold.count,n);assert.equal(warm.count,n);
      const stress=!!process.env.FOCUS_STRESS&&warm.measured;
      assert.equal(warm.measured,mode==="adaptive"&&!phone&&n>240&&!process.env.NO_OPTIN);
      await cdp.send("Performance.enable");
      const before=await cdp.send("Performance.getMetrics"),c1=await cpus();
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
            owner.scrollTop=y[b]+f*((y[b+1]??y[b])-y[b]);
            const t=await r();intervals.push(t-prev);prev=t;
          }
          await r();await r();
          return {intervals,max,mounted:document.querySelectorAll(".public-market-row").length};
        })();
      },{phone,n});
      const after=await cdp.send("Performance.getMetrics"),c2=await cpus();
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
        return {overlap,gap,clipped,peak,ordered,documentTop,workspaceTop};
      },phone);
      assert.equal(integrity.ordered,0);
      assert.equal(phone?integrity.documentTop:integrity.workspaceTop,0);
      assert.ok(phone?integrity.workspaceTop>0:integrity.documentTop>0);
      if(!variable || (mode==="adaptive"&&!process.env.NO_OPTIN)){
        assert.ok(integrity.clipped<=1.5,JSON.stringify(integrity));
        assert.ok(integrity.overlap<=1.5,JSON.stringify(integrity));
      }
      await page.evaluate(phone=>{const el=phone?document.querySelector(".workspace-scroll"):document.scrollingElement;el.scrollTop=el.scrollHeight;},phone);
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
      await page.goBack({waitUntil:"commit"});await page.waitForURL(/\/rynki(?:\?market-scroll=measured)?$/);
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
      out.results.push({i,key,phone,variable,n,mode,cold,warm,trace,durations,rendererMs:elapsed(c1,c2),integrity,last,restored});
      console.log(mode,key,i+1,trace.intervals.length,integrity.peak,integrity.clipped);
    }finally{await ctx.close();}
    await settle(30);
  }
  out.complete=true;
}finally{
  await browser?.close();
  for(const [server] of servers.values())await new Promise(r=>server.httpServer.close(r));
  await mkdir("dist/markets-measured-bench",{recursive:true});
  await writeFile("dist/markets-measured-bench/"+(process.env.OUT??"public-large")+".json",JSON.stringify(out,null,2));
}
