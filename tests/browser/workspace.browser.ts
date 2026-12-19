import { expect, test } from '@playwright/test';

test('loads the instrument by URL and upgrades old layout links to the fixed workspace', async ({ page }) => {
  await page.goto('/rynki?uklad=obecny&szerokosc=pelna');
  const instrument = page.getByRole('link', { name: /ETH\s*\/\s*USDT|ETHUSDT/i }).first();
  await expect(instrument).toBeVisible();
  await expect(page.locator('.shell')).toHaveAttribute('data-ui-layout', 'wczesniejszy');
  await instrument.click();
  await expect(page).toHaveURL(/\/rynki\/ETHUSDT$/);
  await expect(page.locator('canvas.worker-chart')).toHaveAttribute('data-visible-bars', /^[1-9]\d*$/);
  await page.reload();
  await expect(page).toHaveTitle(/ETHUSDT/);
  await page.goBack();
  await expect(page).toHaveURL(/\/rynki\?uklad=obecny&szerokosc=pelna/);
  await expect(instrument).toBeVisible();
  await expect(page.locator('.shell')).toHaveAttribute('data-ui-layout', 'wczesniejszy');
});

test('charts allow annotations and undo', async ({ page }) => {
  await page.goto('/rynki/BTCUSDT');
  const chart = page.locator('canvas.worker-chart');
  await expect(chart).toHaveAttribute('data-visible-bars', /^[1-9]\d*$/);
  await page.getByRole('button', { name: 'Linia', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Linia', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await chart.click({ position: { x: 65, y: 65 } });
  await chart.click({ position: { x: 180, y: 100 } });
  await expect(chart).toHaveAttribute('data-line-count', '1');
  await page.getByRole('button', { name: 'Cofnij linię' }).click();
  await expect(chart).toHaveAttribute('data-line-count', '0');
});

test('the chat renders a streamed local answer and clears it', async ({ page }) => {
  await page.goto('/czat');
  const input = page.getByRole('textbox', { name: 'Pytanie do przewodnika' });
  await input.fill('Co to jest spread?');
  const log = page.getByRole('log', { name: 'Wiadomości' });
  await page.getByRole('button', { name: 'Wyślij', exact: true }).click();
  await expect(log).toHaveAttribute('aria-busy', 'true');
  await expect(log).toContainText('Co to jest spread?');
  await expect(log).toHaveAttribute('aria-busy', 'false');
  await expect(log.locator('.guide-answer').last()).toContainText(/spread/i);
  await page.getByRole('button', { name: 'Wyczyść', exact: true }).click();
  await expect(log).not.toContainText('Co to jest spread?');
});

test('falls back to a live main-thread Canvas without OffscreenCanvas', async ({ page }) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(HTMLCanvasElement.prototype, 'transferControlToOffscreen');
  });
  await page.goto('/rynki/BTCUSDT');
  const chart = page.locator('canvas.worker-chart');
  await expect(chart).toHaveAttribute('data-renderer', 'main');
  await expect(chart).toHaveAttribute('data-visible-bars', /^[1-9]\d*$/);
  await expect(page.getByRole('button', { name: 'Przybliż wykres' })).toBeEnabled();
});
