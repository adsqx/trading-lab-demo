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

test("mobile magnifier opens a full-screen searchable view and returns focus",async({page,isMobile})=>{
  test.skip(!isMobile,"mobile modal search");
  await page.route("**/api/paper/events",route=>route.fulfill({status:401,json:{}}));
  await page.emulateMedia({reducedMotion:"reduce"});
  for (const width of [320,390]) {
    const height=380;
    await page.setViewportSize({width,height});
    await page.goto("/");
    const bar=page.locator(".mobile-topbar"), button=bar.getByRole("button",{name:"Wyszukaj instrument"});
    const dialog=page.getByRole("dialog",{name:"Wyszukiwanie instrumentów"});
    const input=dialog.getByRole("combobox",{name:"Wyszukaj instrument"});
    const scroller=page.locator(".workspace-scroll");
    await scroller.evaluate(el=>el.scrollTo(0,126));
    await expect(page.locator(".shell")).toHaveAttribute("data-header","compact");
    const scroll=await scroller.evaluate(el=>el.scrollTop);
    const before=await bar.boundingBox();
    await expect(dialog).toHaveCount(0);
    await expect(button).toHaveAttribute("aria-expanded","false");
    await button.tap();
    await expect(input).toBeFocused();
    expect(await dialog.boundingBox()).toEqual({x:0,y:0,width,height});
    expect(await dialog.evaluate(el=>getComputedStyle(document.body).overflow==="hidden"&&
      el.contains(document.elementFromPoint(16,16))&&el.contains(document.elementFromPoint(16,innerHeight-8)))).toBe(true);
    await expect(page).toHaveURL(/\/$/);
    const field=(await input.boundingBox())!;
    expect(field.width).toBeGreaterThan(180);
    const results=dialog.locator(".lookup-popover");
    expect(await results.evaluate(el=>Math.abs(el.getBoundingClientRect().bottom-innerHeight)<1)).toBe(true);
    await input.fill("XYZXYZXYZXYZ");
    await expect(dialog.getByText("Brak pasujących instrumentów")).toBeVisible();
    await input.fill("USDT");
    await expect(dialog.getByRole("listbox")).toBeVisible();
    expect(await results.evaluate(el=>el.scrollHeight>el.clientHeight)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(button).toBeFocused();
    expect(await bar.boundingBox()).toEqual(before);
    expect(await scroller.evaluate(el=>el.scrollTop)).toBe(scroll);
    await button.tap();
    await expect(input).toHaveValue("");
    await dialog.getByRole("button",{name:"Wróć z wyszukiwania"}).tap();
    await expect(button).toBeFocused();
    await button.tap();
    await input.fill("ETHUSDT");
    await dialog.getByRole("option",{name:/^ETHUSDT/}).first().tap();
    await expect(page).toHaveURL(/\/rynki\/ETHUSDT$/);
    await expect(dialog).toHaveCount(0);
    await page.goBack();
    await expect(button).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  }
});
