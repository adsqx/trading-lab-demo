import {expect, test} from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import {fileURLToPath} from "node:url";

test("the browser-only edition has no data transport or account configuration",()=>{
 const root=dirname(fileURLToPath(import.meta.url));
 const files=readdirSync(root,{recursive:true,encoding:"utf8"});
 for (const file of files) {
   if (!/\.(tsx?|css)$/.test(file)||file.endsWith(".test.ts")) continue;
   const source=readFileSync(join(root,file),"utf8");
   expect(source).not.toMatch(/\bfetch\s*\(|\b(?:XMLHttpRequest|EventSource|WebSocket|sendBeacon)\b|\/api\/|import\.meta\.env/);
   expect(source).not.toMatch(/\b(?:innerHTML|outerHTML)\b/);
 }
});
