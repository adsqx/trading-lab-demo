import { expect, test, type Page } from "@playwright/test";

const step = 300_000;
const provider = "https://data-api.binance.vision";
function fixtureNow() {
  const now = Date.now(), start = Math.floor(now / step) * step;
  return { now, start, candles: Array.from({ length: 60 }, (_, i) => {
    const t = start - step * (59 - i);
    return [t, "1234", "1250", "1200", "1238", "5", t + step - 1];
  }) };
}

async function makeRest(page: Page) {
  const hits: string[] = [];
  const tickerValue = "1234.56";
  await page.route(provider + "/api/v3/**", async route => {
    const u = new URL(route.request().url()), { candles } = fixtureNow();
    hits.push(u.pathname);
    if (u.pathname.endsWith("/klines")) return route.fulfill({ json: candles });
    if (u.pathname.endsWith("/depth")) return route.fulfill({ json: { lastUpdateId: 42, bids:[["1234","1"]], asks:[["1235","2"]] } });
    return route.fulfill({ json: {
      symbol: u.searchParams.get("symbol"), lastPrice: tickerValue, priceChangePercent: "3.25", lowPrice:"1200",
      highPrice:"1250", quoteVolume: "100000", closeTime:Date.now(),
    } });
  });
  return { hits };
}

test("default demo opens no exchange connection; Spot uses real-data shape and labels REST fallback", async ({page}) => {
  const { hits } = await makeRest(page);
  await page.routeWebSocket(/^wss:\/\/stream\.binance\.vision\//, ws => ws.close({code:1001}));
  const response = await page.goto("/rynki/BTCUSDT");
  expect(response?.headers()["content-security-policy"]).toContain(
    "connect-src 'self' https://data-api.binance.vision wss://stream.binance.vision;"
  );
  const mode = page.getByRole("group",{name:"Źródło danych instrumentu"});
  // Open the panel before toggling to reproduce the mobile sheet scroll-owner case.
  await page.locator("details.tl-diagnostics summary").click();
  const receipt = page.locator('.tl-diagnostics [data-diagnostic="receipt-age"]');
  await expect(receipt).toHaveText("—");
  await expect(mode.getByRole("button",{name:"Symulacja"})).toHaveAttribute("aria-pressed","true");
  expect(hits).toHaveLength(0);
  await mode.getByRole("button",{name:"Binance Spot"}).click();
  await expect(page.getByText("Binance Spot · tylko odczyt · Odczyt okresowy · REST.", {exact:true})).toBeVisible();
  await expect(page.locator(".public-demo-graph .price strong")).toHaveText(/1\s?234,56/);
  await expect(page.locator(".public-depth .spot-source-status")).toHaveText("Binance Spot · Top 5 · REST");
  await expect(page.locator("canvas.worker-chart")).toHaveAttribute("data-visible-bars",/[1-9]/);
  await expect(page.getByRole("button",{name:"30s", exact:true})).toHaveCount(0);
  await expect(receipt).not.toHaveText("—");
  const before = hits.length;
  await mode.getByRole("button",{name:"Symulacja"}).click();
  await expect(page.getByRole("button",{name:"30s", exact:true})).toBeVisible();
  await expect(page.locator(".public-demo-graph .price strong")).not.toHaveText(/1\s?234,56/);
  await expect(receipt).toHaveText("—");
  expect(hits.length).toBe(before);
});

test("only an accepted Spot event reports live; socket reconnect resubscribes", async ({page}) => {
  await makeRest(page);
  let connections = 0;
  await page.routeWebSocket(/^wss:\/\/stream\.binance\.vision\//, ws => {
    connections++;
    if (connections === 1) { ws.close({code:1001}); return; }
    const at = Date.now();
    ws.send(JSON.stringify({stream:"btcusdt@ticker",data:{ e:"24hrTicker", E:at, s:"BTCUSDT", c:"1244.23", P:"4.56", l:"1200", h:"1260", q:"260000"}}));
  });
  await page.goto("/rynki/BTCUSDT");
  await page.getByRole("group",{name:"Źródło danych instrumentu"}).getByRole("button",{name:"Binance Spot"}).click();
  await expect.poll(() => connections).toBeGreaterThan(1);
  await expect(page.getByText("Binance Spot · tylko odczyt · Na żywo · WebSocket.", {exact:true})).toBeVisible();
  await expect(page.locator(".public-demo-graph .price strong")).toHaveText(/1\s?244,23/);
});

test("unsupported instrument does not silently substitute simulation", async ({ page }) => {
  const { hits } = await makeRest(page);
  let sockets = 0;
  await page.routeWebSocket(/^wss:\/\/stream\.binance\.vision\//, () => { sockets++; });
  await page.goto("/rynki/BTCUSDC");
  await page.getByRole("button",{name:"Binance Spot", exact:true}).click();
  await expect(page.getByText(/instrument poza zakresem Spot/)).toBeVisible();
  await expect(page.locator(".public-demo-graph")).toHaveCount(0);
  expect(hits).toHaveLength(0);
  expect(sockets).toBe(0);
});
