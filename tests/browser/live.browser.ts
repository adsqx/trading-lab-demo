import {expect, test} from "@playwright/test";

test("simulation advances atomically, supports manual playback and keeps scanner language honest", async ({page})=>{
  const errors: string[] = [];
  page.on("pageerror", e=>errors.push(e.message));
  await page.goto("/analityka");
  const main = page.locator(".analytics-page"), canvas = main.locator("canvas");
  const start = await main.getAttribute("data-time");
  await expect(main).not.toHaveAttribute("data-time", start!);
  await main.getByRole("button", {name:"Wstrzymaj"}).click();
  const paused = Number(await main.getAttribute("data-time"));
  const value = await main.locator(".analytics-metric strong").first().textContent();
  await page.waitForTimeout(1100);
  await expect(main).toHaveAttribute("data-time", String(paused));
  await main.getByRole("button", {name:"+15 min"}).click();
  await expect(main).toHaveAttribute("data-time", String(paused+900000));
  await expect(main.locator(".analytics-metric strong").first()).not.toHaveText(value!);
  await expect(canvas).toHaveAttribute("data-revision", "BTCUSDT:1:"+(paused+900000));
  await main.locator("select").selectOption("ETHUSDT");
  await main.getByRole("button",{name:"7 d"}).click();
  await expect(canvas).toHaveAttribute("data-revision", "ETHUSDT:7:"+(paused+900000));
  await main.getByRole("button",{name:"Od początku"}).click();
  await expect(main).toHaveAttribute("data-time",start!);
  await main.getByRole("searchbox").fill("BTCUSDT");
  await expect(main.getByRole("button",{name:"Zmiana ↓"})).toBeVisible();
  await expect(main.locator("tbody tr")).toHaveCount(1);
  await expect(main.locator("tbody .loss")).toBeVisible();
  await main.getByRole("button",{name:"Wznów"}).click();
  await expect(main).not.toHaveAttribute("data-time", start!);
  await page.evaluate(()=>{
    if(matchMedia("(max-width:620px)").matches)document.querySelector(".workspace-scroll")!.scrollTo(0,0);
    else window.scrollTo(0,0);
  });
  await page.waitForTimeout(300);
  await page.screenshot({path:test.info().outputPath("simulation.png"),scale:"css"});
  expect(errors).toEqual([]);
});

test("global search, sort and keyboard jumps reach the tail without loading pages",async({page})=>{
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto("/rynki");
  const list=page.locator(".markets-list");
  await expect(list).toHaveAttribute("data-windowed","true");
  const first=list.getByRole("link").first();
  await first.focus();
  await page.keyboard.press("End");
  const last=list.locator('[aria-posinset="120"] a');
  await expect(last).toBeFocused();
  await expect(last).toBeInViewport();
  await page.keyboard.press("Home");
  await expect(list.locator('[aria-posinset="1"] a')).toBeFocused();
  await page.locator(".directory-order").selectOption("gainers");
  await expect(list.locator(".market-change").first()).toHaveClass(/positive/);
  const input=page.locator("#public-market-search");
  for (const query of ["USDC","STXUSDC","not-here",""]) {
    await input.fill(query);
    if(query==="USDC") await expect(list.getByRole("link")).toHaveCount(60);
    if(query==="STXUSDC") await expect(list.getByRole("link")).toHaveCount(1);
    if(query==="not-here") await expect(page.locator(".markets-note")).toBeVisible();
  }
  await expect(list).toHaveAttribute("data-windowed","true");
  expect(errors).toEqual([]);
});

for (const mode of ["wczesniejszy","obecny","nastepny","nastepny-z-boksami"]) {
  test("preserve scroll and focus in "+mode,async({page,isMobile})=>{
    // The cards layout should fall back to the edge layout on desktop.
    const errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto("/rynki?uklad="+mode);
    const list=page.locator(".markets-list");
    await expect(list).toHaveAttribute("data-windowed","true");
    const scroll=()=>isMobile?page.locator(".workspace-scroll").evaluate(el=>el.scrollTop):page.evaluate(()=>document.scrollingElement!.scrollTop);
    if(isMobile)await page.locator(".workspace-scroll").evaluate(el=>el.scrollTo(0,4400));
    else await page.evaluate(()=>window.scrollTo(0,4400));
    await page.waitForTimeout(350);
    const target=await list.evaluate(el=>Array.from(el.querySelectorAll("li")).find(row=>{
      const y=row.getBoundingClientRect().y;
      return y>230 && y<410;
    })?.getAttribute("aria-posinset"));
    expect(Number(target)).toBeGreaterThan(48);
    const link=list.locator('[aria-posinset="'+target+'"] a');
    const before=await scroll();
    await link.click();
    await expect(page.locator(".worker-chart")).toBeVisible();
    if(isMobile)await page.getByRole("button",{name:"Zamknij panel instrumentu"}).click();
    else await page.goBack();
    await expect(link).toBeFocused();
    await expect(link).toBeInViewport();
    await page.waitForTimeout(250);
    expect(Math.abs((await scroll())-before)).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });
}

test("both desktop rails translate once with the workspace then stay put",async({page,isMobile})=>{
  test.setTimeout(90_000); // Nine same-shell routes plus animation settling at each scroll position.
  if (isMobile) {
    await page.goto("/analityka");
    await expect(page.locator(".sidebar")).toBeHidden();
    await page.locator(".analytics-context").scrollIntoViewIfNeeded();
    await expect(page.locator(".analytics-context")).toBeInViewport();
    await expect(page.locator(".phone-nav")).toBeInViewport();
    return;
  }
  for (const mode of ["wczesniejszy","obecny","nastepny"]) {
    for(const route of ["/analityka","/rynki/BTCUSDT","/rynki"]) {
      await page.goto(route+"?uklad="+mode);
      const positions=()=>page.locator(".workspace-left-rail,.workspace-context:not([hidden])")
        .evaluateAll(nodes=>nodes.map(el=>[el.getBoundingClientRect().x,el.getBoundingClientRect().y]));
      const before=await positions();
      expect(before).toHaveLength(route==="/rynki"?1:2);
      const viewport=page.locator(".workspace-scroll");
      // A real wheel must reach content and not the chart's zoom handler.
      const bounds=(await viewport.boundingBox())!;
      await page.mouse.move(bounds.x+5,bounds.y+45);
      const documentTop=()=>page.evaluate(()=>document.scrollingElement!.scrollTop);
      const start=await documentTop();
      const shell=page.locator(".shell");
      const expectRails=async(label:string,offset?:number)=>{
        await expect.poll(async()=>{
          const shift=offset??((await shell.getAttribute("data-header"))==="compact"?16:0);
          const actual=await positions();
          return Math.max(...actual.flatMap(([x,y],i)=>[
            Math.abs(x!-before[i]![0]!),
            Math.abs(y!-(before[i]![1]!-shift)),
          ]));
        },{message:label}).toBeLessThanOrEqual(1);
      };
      await page.mouse.wheel(0,120);
      await expect.poll(documentTop).toBeGreaterThan(start);
      expect(await viewport.evaluate(el=>el.scrollTop)).toBe(0);
      await expect(shell).toHaveAttribute("data-header","compact");
      await expectRails(mode+" "+route+" wheel",16);
      for (const y of [1,8,200,99999,0]) {
        await page.evaluate(y=>window.scrollTo(0,y),y);
        expect(await viewport.evaluate(el=>el.scrollTop)).toBe(0);
        await expectRails(mode+" "+route+" "+y,y===0?0:undefined);
      }
    }
  }
});
