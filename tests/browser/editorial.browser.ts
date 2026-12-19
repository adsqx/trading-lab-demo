import { expect,test } from "@playwright/test";

test("keeps the existing market cards and adds native snap shortcuts", async({page,isMobile,context})=>{
  const errors:string[]=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.addInitScript(()=>{
    localStorage.setItem("trading-lab-layout","nastepny-z-boksami");
    localStorage.setItem("trading-lab-workspace-width","marginesy");
  });
  await page.goto("/?uklad=obecny&szerokosc=marginesy");
  await expect(page.locator(".shell")).toHaveAttribute("data-ui-layout","wczesniejszy");
  expect(await page.locator(".layout-variant-button,.mobile-layout-picker,.layout-width-button").count()).toBe(0);
  await expect(page.locator(".market-pulse")).toBeVisible();
  const original=page.locator(".market-pulse");
  const originalPager=original.getByRole("group",{name:"Wybór karty"}).getByRole("button");
  await originalPager.nth(1).click();
  await expect(originalPager.nth(1)).toHaveAttribute("aria-pressed","true");
  await originalPager.first().click();
  await expect(originalPager.first()).toHaveAttribute("aria-pressed","true");
  expect(await page.locator(".dashboard-insights").evaluate(e=>e.previousElementSibling?.classList.contains("market-pulse"))).toBe(true);
  const track=page.getByRole("list",{name:"Skróty i dane rynkowe"});
  await expect(track.locator("li")).toHaveCount(4);
  expect(await track.evaluate(e=>getComputedStyle(e).scrollSnapType)).toBe("x mandatory");
  expect(await track.locator("li").first().evaluate(e=>getComputedStyle(e).scrollSnapStop)).toBe("always");
  await track.scrollIntoViewIfNeeded();
  if (isMobile) {
    const bounds=(await track.boundingBox())!;
    const second=(await track.locator("li").nth(1).boundingBox())!;
    expect(second.x).toBeLessThan(bounds.x+bounds.width);
    expect(second.x+second.width).toBeGreaterThan(bounds.x+bounds.width);
    const cdp=await context.newCDPSession(page);
    const y=Math.round(bounds.y+bounds.height/2);
    const x=Math.round(bounds.x+bounds.width*.78);
    const swipes=9;
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
    for(let i=1;i<=swipes;i++){
      await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x-22*i,y}]});
      await page.waitForTimeout(20);
    }
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    const next=await track.evaluate(e=>(e.children[1] as HTMLElement).offsetLeft-(e.children[0] as HTMLElement).offsetLeft);
    await expect.poll(()=>track.evaluate(e=>Math.round(e.scrollLeft))).toBeCloseTo(next,-1);
  } else {
    await track.focus();
    await expect(track).toBeFocused();
    await track.locator("li").first().getByRole("link").focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/rynki$/);
  }
  expect(errors).toEqual([]);
});

test("compaction keeps search and theme controls and desktop rails stay put", async({page,isMobile})=>{
  await page.goto("/analityka");
  const rail=page.locator(".workspace-left-rail");
  const bar=page.locator(isMobile ? ".mobile-topbar" : ".topbar");
  const before=(await bar.boundingBox())!;
  const sticky=isMobile?null:await rail.boundingBox();
  const viewport=page.locator(".workspace-scroll");
  if (isMobile) {
    await viewport.evaluate(el=>el.scrollTo(0,350));
  } else {
    await page.mouse.move(600,480);
    await page.mouse.wheel(0,350);
    await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeGreaterThan(24);
    expect(await viewport.evaluate(el=>el.scrollTop)).toBe(0);
  }
  await expect(page.locator(".shell")).toHaveAttribute("data-header","compact");
  expect((await bar.boundingBox())!.height).toBeLessThan(before.height);
  if (!isMobile) expect((await rail.boundingBox())?.y).toBe(sticky?.y);
  const search=bar.getByLabel("Wyszukaj instrument");
  await expect(search).toBeVisible();
  await bar.getByRole("button",{name:"Przełącz motyw"}).click();
  await expect(page.locator(".shell")).toHaveAttribute("data-theme","light");
  await search.click();
  if (isMobile) {
    await expect(page.locator("#public-market-search")).toBeFocused();
    await expect(page).toHaveURL(/\/rynki$/);
  } else {
    await expect(bar.getByRole("listbox")).toBeVisible();
  }
});

test("the square Ring row and lower fan are independent",async({page,isMobile})=>{
  await page.goto("/");
  const ring=page.locator(".dashboard-insights .insight").first();
  const dimensions=(await ring.boundingBox())!;
  expect(dimensions.width/dimensions.height).toBeCloseTo(1.04,1);
  const fan=page.getByRole("region",{name:"Co chcesz sprawdzić?"});
  const current=fan.locator('[data-position="0"]');
  await expect(current).toHaveAttribute("data-workflow","markets");
  expect(await fan.evaluate(el=>!!el.closest(".workspace-main")?.querySelector(".dashboard-insights") && !el.closest(".dashboard-insights"))).toBe(true);
  await fan.scrollIntoViewIfNeeded();
  const front=(await current.boundingBox())!;
  const neighbor=(await fan.locator('[data-position="1"]').boundingBox())!;
  expect(neighbor.x).toBeLessThan(front.x+front.width);
  expect(front.width/front.height).toBeCloseTo(1.04,1);
  const next=fan.getByRole("button",{name:"Następne narzędzie"});
  if(isMobile)await next.tap();
  else await next.click();
  await expect(current).toHaveAttribute("data-workflow","analytics");
  await current.getByRole("button").focus();
  await page.keyboard.press("ArrowRight");
  await expect(current).toHaveAttribute("data-workflow","orders");
  await expect(current.getByRole("button")).toBeFocused();
  await current.getByRole("link",{name:"Otwórz zlecenia"}).click();
  await expect(page).toHaveURL(/\/zlecenia$/);
  await expect(fan).toHaveCount(0);
});
