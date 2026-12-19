import { expect, test, type Page } from "@playwright/test";

type ChartWorkerHarness = {
  workers: Worker[];
  dead: number[];
  fault: (index: number) => void;
};

async function injectHarness(page: Page, mode:"crash" | "stall") {
  // Route the fixture on the same origin. The production CSP deliberately
  // disallows blob workers and should not be weakened to simulate a fault.
  await page.context().route("**/__chart-worker-fixture.js?*", route => {
    const params = new URL(route.request().url()).searchParams;
    const target = params.get("target");
    if (!target || !/^\/assets\/[A-Za-z0-9._-]+\.js$/.test(target)) return route.abort();
    return route.fulfill({ contentType:"application/javascript",body:params.get("mode") === "stall"
      ? "self.onmessage = () => {};"
      : `import ${JSON.stringify(target)};
           self.addEventListener("message", event => {
             if (event.data?.kind === "test-fault") throw new Error("test chart Worker crash");
           });` });
  });
  await page.addInitScript(mode => {
    const original = window.Worker;
    const harness: ChartWorkerHarness = {
      workers: [],
      dead: [],
      fault(index) { this.workers[index].postMessage({kind:"test-fault"}); },
    };
    (window as Window & {chartWorkerHarness?: ChartWorkerHarness}).chartWorkerHarness = harness;
    window.Worker = class InstrumentedWorker extends original {
      constructor(url:URL|string, options?:WorkerOptions) {
        const isChart = options?.name === "trading-candles";
        const stall = mode === "stall" && !harness.workers.length;
        const fixture = new URL("/__chart-worker-fixture.js", location.origin);
        fixture.search = new URLSearchParams({
          mode:stall?"stall":"crash", target:new URL(url, location.href).pathname,
        }).toString();
        super(isChart ? fixture : url, options);
        if (!isChart) return;
        const index = harness.workers.push(this) - 1;
        const terminate = this.terminate.bind(this);
        this.terminate = () => {
          harness.dead.push(index);
          terminate();
        };
      }
    };
  }, mode);
}

test("restarts a crashed interactive Worker once; then uses Canvas 2D with the same completed view", async ({ page }) => {
  await injectHarness(page,"crash");
  await page.goto("/rynki/BTCUSDT");
  const workbench = page.locator(".chart-workbench");
  const chart = page.locator("canvas.worker-chart");
  await expect(workbench).toHaveAttribute("data-chart-phase","worker");
  await expect(chart).toHaveAttribute("data-visible-bars",/^[1-9]\d*$/);
  await page.getByRole("button",{name:"Przybliż wykres"}).click();
  await page.getByRole("button",{name:"Linia",exact:true}).click();
  await expect(page.getByRole("button",{name:"Linia",exact:true})).toHaveAttribute("aria-pressed","true");
  await chart.focus();
  await chart.press("Enter");
  await chart.press("ArrowLeft");
  await chart.press("Enter");
  await expect(chart).toHaveAttribute("data-line-count","1");
  const visible = await chart.getAttribute("data-visible-bars");
  await expect(chart).toBeFocused();
  await page.evaluate(() => (window as Window & {chartWorkerHarness: ChartWorkerHarness}).chartWorkerHarness.fault(0));
  await expect(workbench).toHaveAttribute("data-chart-surface","2");
  await expect(workbench).toHaveAttribute("data-chart-phase","worker");
  await expect(chart).toHaveAttribute("data-visible-bars",visible!);
  await expect(chart).toHaveAttribute("data-line-count","1");
  await expect(chart).toBeFocused();

  await page.evaluate(() => (window as Window & {chartWorkerHarness: ChartWorkerHarness}).chartWorkerHarness.fault(1));
  await expect(workbench).toHaveAttribute("data-chart-phase","fallback");
  await expect(chart).toHaveAttribute("data-renderer","main");
  await expect(chart).toHaveAttribute("data-line-count","1");
  await expect(chart).toHaveAttribute("data-visible-bars",visible!);
  await expect(chart).toBeFocused();
  await chart.press("Delete");
  await expect(chart).toHaveAttribute("data-line-count","0");
  expect(await page.evaluate(() => {
    const h=(window as Window & {chartWorkerHarness: ChartWorkerHarness}).chartWorkerHarness;
    return { started:h.workers.length,terminated:h.dead };
  })).toEqual({started:2,terminated:[0,1]});
});

test("recovers from a stalled startup and releases its replacement on navigation", async ({ page }) => {
  await injectHarness(page,"stall");
  await page.goto("/rynki/ETHUSDT");
  const workbench = page.locator(".chart-workbench");
  await expect(workbench).toHaveAttribute("data-chart-surface","2",{timeout:10_000});
  await expect(workbench).toHaveAttribute("data-chart-phase","worker");
  await expect(page.locator("canvas.worker-chart")).toHaveAttribute("data-visible-bars",/^[1-9]\d*$/);
  await page.evaluate(() => {
    window.history.pushState(null,"","/rynki");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(workbench).toHaveCount(0);
  expect(await page.evaluate(() => (window as Window & {chartWorkerHarness: ChartWorkerHarness}).chartWorkerHarness.dead)).toEqual([0,1]);
});

test("reports real chart draws only after diagnostics are enabled", async ({ page }) => {
  await page.addInitScript(() => {
    const samples: Record<string,unknown>[] = [];
    (window as Window & {chartSamples?: typeof samples}).chartSamples = samples;
    window.addEventListener("trading-lab:chart-diagnostics", event => {
      samples.push((event as CustomEvent<Record<string,unknown>>).detail);
    });
  });
  await page.goto("/rynki/BTCUSDT");
  await expect(page.locator(".chart-workbench")).toHaveAttribute("data-chart-phase","worker");
  const count = () => page.evaluate(() => (window as Window & {chartSamples: Record<string,unknown>[]}).chartSamples
    .filter(sample=>typeof sample.drawMs==="number").length);
  expect(await count()).toBe(0);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("trading-lab:diagnostics-toggle",{detail:{active:true}})));
  await expect.poll(count).toBe(1);
});
