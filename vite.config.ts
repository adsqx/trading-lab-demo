import { defineConfig } from "vite";
import solid from "vite-plugin-solid";
import { publicMarketPolicy } from "./hosting/content-security-policy";

export default defineConfig({
  plugins:[solid()], build:{target:"es2022"},
  preview: { headers: { "Content-Security-Policy": publicMarketPolicy, "Referrer-Policy": "no-referrer" } },
});
