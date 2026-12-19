import {expect, test} from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import {fileURLToPath} from "node:url";

test("transport is limited to fixed public market-data and same-origin paper paths",()=>{
 const root=dirname(fileURLToPath(import.meta.url));
 const files=readdirSync(root,{recursive:true,encoding:"utf8"});
 for (const file of files) {
   if (!/\.(tsx?|css)$/.test(file)||file.endsWith(".test.ts")) continue;
   const source=readFileSync(join(root,file),"utf8");
   if (file === "paper/client.ts") {
     expect(source).not.toMatch(/https?:|WebSocket|apiKey|secret|import\.meta\.env|innerHTML|outerHTML/i);
     expect([...new Set(source.match(/\/api\/[^" ]+/g))].sort()).toEqual(["/api/paper/events", "/api/paper/orders", "/api/paper/session"]);
     continue;
   }
   expect(source).not.toMatch(/\b(?:XMLHttpRequest|EventSource|sendBeacon)\b|import\.meta\.env/);
   if (file !== "live-market-feed.ts") {
     expect(source).not.toMatch(/\bfetch\s*\(|\bnew\s+WebSocket\b/);
   }
   if (file !== "live-market-protocol.ts") expect(source).not.toContain("/api/");
   else {
     const routes = [...source.matchAll(/"\/api\/[^"?]+/g)].map(x => x[0]);
     expect(routes).toEqual(['"/api/v3/klines','"/api/v3/ticker/24hr','"/api/v3/depth']);
   }
   expect(source).not.toMatch(/\b(?:innerHTML|outerHTML)\b/);
 }
});
