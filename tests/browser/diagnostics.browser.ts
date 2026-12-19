import { expect, test } from "@playwright/test";

test("diagnostics are opt-in, keyboard operable, truthful and fit the viewport", async ({ page }) => {
  await page.addInitScript(() => {
    const toggles: boolean[] = [];
    Object.defineProperty(window, "__tlDiagnosticToggles", { value: toggles });
    window.addEventListener("trading-lab:diagnostics-toggle", (event) => {
      toggles.push((event as CustomEvent<{ active: boolean }>).detail.active);
    });
  });
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto("/rynki/BTCUSDT");
  const disclosure = page.locator("details.tl-diagnostics");
  const summary = disclosure.locator("summary");
  await expect(summary).toHaveText(/Diagnostyka/);
  const metrics = page.getByRole("region", { name: "Pomiary Trading Lab" });
  await expect(metrics).toHaveCount(0);
  const runningSamples = () => page.evaluate(() => (window as Window & { __tlDiagnosticToggles?: boolean[] }).__tlDiagnosticToggles);
  expect(await runningSamples()).toEqual([]);
  await summary.focus();
  await summary.press("Space");
  await expect(disclosure).toHaveAttribute("open", "");
  await expect(metrics).toBeVisible();
  await expect(metrics.locator('[data-diagnostic="source"]')).toHaveText("Symulacja");
  await expect(metrics.locator('[data-diagnostic="event-rate"]')).toHaveText("—");
  await expect(metrics.locator('[data-diagnostic="receipt-age"]')).toHaveText("—");
  await expect(metrics.locator('[data-diagnostic="fps"]')).toHaveText(/^\d/);
  await expect(metrics.locator('[data-diagnostic="frame-p95"]')).toHaveText(/ms$/);
  const body = await metrics.boundingBox();
  const viewport = page.viewportSize()!;
  expect(body?.x).toBeGreaterThanOrEqual(0);
  expect(body!.x + body!.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(await runningSamples()).toContain(true);
  await summary.press("Space");
  await expect(metrics).toHaveCount(0);
  await expect.poll(async () => (await runningSamples())?.at(-1)).toBe(false);
  expect(errors).toEqual([]);
});

test("chart observations stay distinct from browser frame timing in either theme", async ({ page }) => {
  // The exact values below exercise the panel's formatting without racing
  // live renderer measurements from the separate Worker implementation.
  await page.addInitScript(() => {
    window.addEventListener("trading-lab:chart-diagnostics", event => {
      if ((event as CustomEvent<{ fixture?: boolean }>).detail?.fixture !== true) {
        event.stopImmediatePropagation();
      }
    }, { capture: true });
  });
  // The mobile instrument sheet intentionally hides the global theme control.
  await page.goto("/");
  // On mobile the toolbar compacts once we scroll down to diagnostics.
  const shell = page.locator(".shell");
  await expect(shell).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Przełącz motyw" }).click();
  await expect(shell).toHaveAttribute("data-theme", "light");
  const chart = page.locator("canvas.worker-chart");
  await expect(chart).toBeVisible();
  const summary = page.locator("details.tl-diagnostics summary");
  await summary.click();
  const metrics = page.getByRole("region", { name: "Pomiary Trading Lab" });
  await expect(metrics).toBeVisible();
  await chart.evaluate((el) => el.dispatchEvent(new CustomEvent("trading-lab:chart-diagnostics", {
    bubbles: true,
    detail: { fixture: true, mode: "worker", restarts: 2, failures: 2, drawMs: 1.25, queueDepth: 3, droppedInputs: 0 },
  })));
  await expect(metrics.locator('[data-diagnostic="chart-mode"]')).toHaveText("Worker");
  await expect(metrics.locator('[data-diagnostic="chart-draw"]')).toHaveText("1,25 ms");
  await expect(metrics.locator('[data-diagnostic="chart-queue"]')).toHaveText("3");
  await expect(metrics.locator('[data-diagnostic="chart-dropped"]')).toHaveText("0");
  await expect(metrics).toBeVisible();
});
