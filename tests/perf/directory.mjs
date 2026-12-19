/** Local performance harness. Never loaded by the application or its normal build.
 * Use the same harness on the baseline and the candidate. Duplicate complete
 * synthetic quotes after startup so only directory scaling is measured.
 */
import { build, preview } from "vite";
import { chromium } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const outDir = await mkdtemp(join(tmpdir(), "directory-bench-"));
const plugin = {
  name: "market-catalog-fixture",
  enforce: "pre",
  transform(src, id) {
    if (id.endsWith("/ui/workspace/market-window.ts") && process.argv.includes("--crossover")) {
      return src.replace(/windowThreshold = [0-9]+/, 'windowThreshold = Number(new URLSearchParams(location.search).get("threshold"))');
    }
    if (!id.endsWith("/ui/simulator.ts")) return;
    return src + `
    const size = Number(new URLSearchParams(location.search).get("size"));
    const base = catalog.slice();
    if (size>0 && size<catalog.length) catalog.length=size;
    for(let i=catalog.length;i<size;i++){
      const origin=base[i%base.length], baseAsset="X"+i, symbol=baseAsset+origin.quoteAsset;
      catalog.push({...origin,baseAsset,symbol});
      quotes.set(symbol,{...quotes.get(origin.symbol)!,symbol});
      traces.set(symbol,traces.get(origin.symbol)!);
    }`;
  },
};
let server, browser;
try {
  await build({logLevel:"error", plugins:[plugin], build:{outDir}});
  server=await preview({logLevel:"error", build:{outDir}, preview:{host:"127.0.0.1",port:4196,strictPort:true}});
  browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  const crossover = process.argv.includes("--crossover");
  const sizes = crossover ? [48,64,96,120,574] : [0,574,2000,10000];
  for(const size of sizes) for(const threshold of crossover?[999,0]:[64]){
    await page.goto("http://127.0.0.1:4196/zlecenia?size="+size+"&threshold="+threshold);
    await page.waitForSelector(":is(.workspace-left-rail,.top-quick-nav) a");
    await page.evaluate(()=>document.fonts.ready);
    const metrics=await page.evaluate(async ()=>{
      const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      const rows=()=>document.querySelectorAll(".public-market-row").length;
      const t=performance.now();
      document.querySelector(':is(.workspace-left-rail,.top-quick-nav) a[href^="/rynki"]').click();
      const mount=performance.now()-t;
      const layoutHeight=document.querySelector(".markets-list").getBoundingClientRect().height;
      const layout=performance.now()-t;
      if (!layoutHeight) throw Error("No rows laid out");
      await frame(); await frame();
      const entry=performance.now()-t, first=rows();
      const catalog=Number(document.querySelector(".directory-count small").textContent);
      const start=performance.now();
      let clicks=0;
      // Lower bound: batch legacy clicks into one task and force layout once.
      while(document.querySelector(".market-load-more") && clicks<250){
        document.querySelector(".market-load-more").click();clicks++;
      }
      const viewport=matchMedia("(max-width:620px)").matches
        ? document.querySelector(".workspace-scroll") : document.scrollingElement;
      const depth=viewport.scrollHeight-viewport.clientHeight;
      if(depth<1)throw Error("Directory did not overflow its scrolling surface");
      const prepare=performance.now()-start;
      await frame();await frame();
      const gaps=[];
      let prev=await frame(),peak=rows();
      for(let i=1;i<=60;i++){
        viewport.scrollTo(0,depth*i/60);
        const now=await frame();
        gaps.push(now-prev);prev=now;
        peak=Math.max(peak,rows());
      }
      await frame();await frame();
      const last=document.querySelector(".public-market-row:last-child");
      const end=last?.getAttribute("aria-posinset")??rows();
      const nodes=document.querySelectorAll(".markets-list *").length;
      const target=last.querySelector(".market-pair small").textContent;
      const input=document.querySelector(".directory-filter input");
      const search=performance.now();input.value=target;input.dispatchEvent(new Event("input",{bubbles:true}));
      await frame();await frame();
      if(Number(end)!==catalog||rows()!==1||document.querySelector(".market-pair small").textContent!==target)
        throw Error("The tail or full catalog search was lost.");
      return {catalog,first,mount:+mount.toFixed(1),layout:+layout.toFixed(1),entryMs:Math.round(entry),moreClicks:clicks,prepareMs:Math.round(prepare),
        peakRows:peak,tailNodes:nodes,frameP95:+gaps.sort((a,b)=>a-b)[56].toFixed(1),over33ms:gaps.filter(d=>d>33.4).length,
        searchMs:Math.round(performance.now()-search)};
    });
    console.log(JSON.stringify(metrics));
  }
} finally {
  await browser?.close();
  await server?.close();
  await rm(outDir, {recursive:true,force:true});
}
