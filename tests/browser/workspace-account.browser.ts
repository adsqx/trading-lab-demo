import { expect,test } from "@playwright/test";

const portfolio = {
  portfolioId:"browser-fixture",version:2,cash:"8765.43",currency:"USDT",
  positions:[{symbol:"ETHUSDT",quantity:"0.25",costBasis:"612.50",realizedPnl:"0"}],
  fills:[{id:"fixture-fill",symbol:"ETHUSDT",side:"buy",quantity:"0.25",price:"2450",
    notional:"612.5",at:1700000000000,quoteAt:1700000000000,version:2,source:"fixture"}],
};
const renderPortfolio = (item: typeof portfolio) =>
  "id: "+item.version+"\nevent: portfolio\ndata: "+JSON.stringify(item)+"\n\n";

test("Dashboard never creates or writes a portfolio and reuses a signed session snapshot after reload",async({page,isMobile})=>{
  const writes:string[] = [];
  let reads=0;
  let existingSession=false;
  await page.route("**/api/paper/**",route=>{
    const req=route.request(), path=new URL(req.url()).pathname;
    if(path!=="/api/paper/events" || req.method()!=="GET") {
      writes.push(req.method()+" "+path);
      return route.fulfill({status:403,json:{}});
    }
    reads++;
    return route.fulfill(existingSession
      ? {status:200,contentType:"text/event-stream",body:renderPortfolio(portfolio)}
      : {status:401,contentType:"application/json",body:"{}"});
  });
  const errors: string[]=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto("/");
  const dashboard=page.getByRole("region",{name:"Portfel i aktywność"});
  const bar=page.locator(isMobile?".mobile-topbar":".topbar");
  await expect(bar.locator(".workspace-account-badge")).toContainText("Niedostępne");
  await expect(dashboard).toContainText("Tryb Demo nie obsługuje zleceń cyklicznych.");
  await expect(dashboard.locator("dt")).toHaveCount(4);
  expect(reads).toBe(1);
  expect(writes).toEqual([]);

  existingSession=true;
  await page.reload();
  await expect(bar.locator(".workspace-account-badge")).toContainText(/8\s?765,43 USDT/);
  await expect(dashboard).toContainText("Kupno · ETHUSDT");
  await expect(dashboard).toContainText("Bez oczekujących");
  // Navigate without remounting chrome or starting a second connection.
  const navigation=page.getByRole("navigation",{name:isMobile?"Nawigacja mobilna":"Nawigacja przestrzeni"});
  await navigation.getByRole("link",{name:"Rynki"}).click();
  await expect(bar.locator(".workspace-account-badge")).toContainText(/8\s?765,43 USDT/);
  await navigation.getByRole("link",{name:"Panel"}).click();
  await expect(dashboard).toContainText("Kupno · ETHUSDT");
  expect(reads).toBe(2);
  expect(writes).toEqual([]);
  expect(errors).toEqual([]);
});

test("bell opens the same accessible panel and restores keyboard focus",async({page,isMobile})=>{
  await page.route("**/api/paper/events",route=>route.fulfill({status:401,json:{}}));
  await page.goto("/");
  const bar=page.locator(isMobile?".mobile-topbar":".topbar");
  const bell=bar.getByRole("button",{name:"Powiadomienia"});
  if (isMobile) await bell.tap(); else await bell.click();
  const dialog=page.getByRole("dialog",{name:"Powiadomienia"});
  await expect(dialog.getByRole("heading")).toBeFocused();
  await expect(dialog).toContainText("Nie ma nowych powiadomień.");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(bell).toBeFocused();
});

test("mobile search expands on the same row and can navigate with keys or touch",async({page,isMobile})=>{
  test.skip(!isMobile,"mobile same-row header");
  await page.route("**/api/paper/events",route=>route.fulfill({status:401,json:{}}));
  for (const width of [320,390]) {
    await page.setViewportSize({width,height:520});
    await page.goto("/");
    const bar=page.locator(".mobile-topbar"), button=bar.getByRole("button",{name:"Wyszukaj instrument"});
    const input=bar.getByRole("combobox",{name:"Wyszukaj instrument"});
    const bell=bar.getByRole("button",{name:"Powiadomienia"});
    const before=(await bell.boundingBox())!;
    await button.tap();
    await expect(input).toBeFocused();
    await expect(button).toBeHidden();
    await expect(bar.locator(".workspace-account-badge")).toBeHidden();
    await expect(page).toHaveURL(/\/$/);
    await expect(bell).toBeHidden();
    const field=(await input.boundingBox())!;
    expect(field.width).toBeGreaterThan(180);
    expect(field.y).toBeLessThan(before.y+6);
    await input.fill("ETH");
    await expect(bar.getByRole("listbox")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(input).toBeHidden();
    await expect(button).toBeFocused();
    await expect(bar.locator(".workspace-account-badge")).toBeVisible();
    expect((await bell.boundingBox())?.y).toBe(before.y);
    await button.tap();
    await bar.getByRole("button",{name:"Zamknij wyszukiwanie"}).tap();
    await expect(button).toBeFocused();
    await button.tap();
    await input.fill("ETHUSDT");
    await bar.getByRole("option",{name:/ETHUSDT/}).first().tap();
    await expect(page).toHaveURL(/\/rynki\/ETHUSDT$/);
    await page.goBack();
    await expect(button).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  }
});
