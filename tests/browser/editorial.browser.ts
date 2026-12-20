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
  expect(await page.locator(".dashboard-account").evaluate(e=>e.previousElementSibling?.classList.contains("market-pulse"))).toBe(true);
  expect(await page.locator('.dashboard-insights[data-rail="ring"]').evaluate(e=>e.previousElementSibling?.classList.contains("dashboard-account"))).toBe(true);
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

test("compaction keeps controls and moves the whole workspace once", async({page,isMobile})=>{
  await page.goto("/analityka");
  const rail=page.locator(".workspace-left-rail");
  const bar=page.locator(isMobile ? ".mobile-topbar" : ".topbar");
  const paintHeight=()=>bar.evaluate(e=>e.getBoundingClientRect().height);
  const before=await paintHeight();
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
  await expect.poll(paintHeight).toBeLessThan(before-12);
  if (!isMobile) expect((await rail.boundingBox())?.y).toBeCloseTo(sticky!.y-16,0);
  const search=bar.getByRole(isMobile?"button":"combobox",{name:"Wyszukaj instrument"});
  await expect(search).toBeVisible();
  await bar.getByRole("button",{name:"Przełącz motyw"}).click();
  await expect(page.locator(".shell")).toHaveAttribute("data-theme","light");
  await search.click();
  if (isMobile) {
    await expect(page.getByRole("dialog",{name:"Wyszukiwanie instrumentów"}).getByRole("combobox")).toBeFocused();
    await expect(page).toHaveURL(/\/analityka$/);
    await page.keyboard.press("Escape");
    await expect(search).toBeFocused();
  } else {
    await expect(bar.getByRole("listbox")).toBeVisible();
  }
});

test("the square Ring row and lower fan are independent",async({page,isMobile})=>{
  await page.goto("/");
  const ring=page.locator('.dashboard-insights[data-rail="ring"] .insight').first();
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

test("the header eases both directions and keeps desktop scroll geometry fixed",async({page,isMobile})=>{
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto("/analityka");
  const frames=await page.evaluate(async phone=>{
    const bar=document.querySelector<HTMLElement>(phone?".mobile-topbar":".topbar")!;
    const panel=document.querySelector<HTMLElement>(".workspace-panel")!;
    const viewport=document.querySelector<HTMLElement>(".workspace-scroll")!;
    const control=bar.querySelector<HTMLElement>(phone?".mobile-theme":".top-actions button")!;
    const rails=[".workspace-left-rail",".workspace-context"].map(s=>document.querySelector<HTMLElement>(s)!);
    const rim=document.querySelector<HTMLElement>(".workspace-frame-lip")!;
    control.focus({preventScroll:true});
    const snapshot=()=>{
      return {
        box:bar.getBoundingClientRect().height,
        motion:phone?panel.getBoundingClientRect().top:control.getBoundingClientRect().y,
        rails:rails.map(e=>e.getBoundingClientRect().y),
        panelShift:new DOMMatrixReadOnly(getComputedStyle(panel).transform==="none"?"":getComputedStyle(panel).transform).m42,
        rim:rim.querySelector("span")!.getBoundingClientRect().bottom,
        center:panel.querySelector(".workspace-main")!.getBoundingClientRect().top+(phone?0:window.scrollY),
        layoutHeight:panel.offsetHeight,
        focus:document.activeElement===control && getComputedStyle(control).visibility==="visible",
        scroll:phone?window.scrollY:viewport.scrollTop,
      };
    };
    const series=async(top:number)=>{
      const result=[snapshot()];
      if(phone)viewport.scrollTo(0,top);else window.scrollTo(0,top);
      for(let i=0;i<20;i++){
        await new Promise(resolve=>requestAnimationFrame(resolve));
        result.push(snapshot());
      }
      return result;
    };
    return [await series(15),await series(0)] as const;
  },isMobile);
  const [down,up]=frames, open=down[0], close=down.at(-1)!;
  expect(open.motion-close.motion).toBeCloseTo(isMobile?22:8,0);
  expect(open.box-close.box).toBe(isMobile?22:16);
  expect(up.at(-1)!.motion).toBeCloseTo(open.motion,0);
  expect(up.at(-1)!.box).toBe(open.box);
  for(const series of frames){
    const intermediate=series.filter(f=>f.motion>close.motion+.2&&f.motion<open.motion-.2);
    // Sample a real intermediate frame in each direction without relying on the test runner's frame rate.
    expect(intermediate.length).toBeGreaterThan(0);
    expect(series.every(f=>f.focus&&f.scroll===0)).toBe(true);
    if(!isMobile){
      expect(series.every(f=>f.layoutHeight===open.layoutHeight)).toBe(true);
      for(const f of series){
        expect(Math.abs(open.rim-f.rim-2*(open.motion-f.motion))).toBeLessThan(.3);
        expect(Math.abs(f.rim-open.rim-f.panelShift)).toBeLessThan(.3);
        expect(Math.abs(f.center-open.center-f.panelShift)).toBeLessThan(.3);
        for (const [i,y] of f.rails.entries()) {
          expect(Math.abs(y-open.rails[i]-f.panelShift)).toBeLessThan(.3);
        }
      }
    }
  }
});

test("shared card rails hide native scrollbar and honor dots, keyboard, and local history",async({page,isMobile})=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/");
  const ring=page.locator('[data-rail="ring"]');
  const track=ring.locator(".insights-track");
  const dots=ring.getByRole("group",{name:"Karty: Rynek w skrócie"}).getByRole("button");
  expect(await track.evaluate(el=>getComputedStyle(el).scrollbarWidth)).toBe("none");
  await expect(dots.first()).toHaveAttribute("aria-current","true");
  if(isMobile)await dots.nth(1).tap();else await dots.nth(1).click();
  await expect(dots.nth(1)).toHaveAttribute("aria-current","true");
  await track.focus();
  await page.keyboard.press("End");
  await expect(dots.last()).toHaveAttribute("aria-current","true");
  await page.keyboard.press("Home");
  await expect(dots.first()).toHaveAttribute("aria-current","true");
  await expect(page.getByRole("region",{name:"Co chcesz sprawdzić?"})).toBeVisible();
  const recent=page.getByRole("region",{name:"Polecane dla Ciebie"});
  await expect(recent.locator(".insights-head")).toContainText("Do odkrycia");
  await recent.getByRole("link",{name:/ETHUSDT/}).click();
  await expect(page).toHaveURL(/\/rynki\/ETHUSDT$/);
  await page.goto("/");
  await expect(recent.locator(".insights-head")).toContainText("Ostatnio oglądane");
  await expect(recent.getByRole("link")).toHaveCount(1);
  await expect(recent.getByRole("link")).toContainText("ETHUSDT");
  const news=page.getByRole("region",{name:"Najnowsze informacje"});
  await expect(news.locator(".insights-head")).toContainText("bez aktualizacji na żywo");
  await expect(news.locator("time")).toHaveCount(4);
  await expect(news.getByRole("link").nth(2)).toHaveAttribute("href",/^https:\/\/ec.europa.eu\/eurostat\//);
});

test("every carousel paints the real Bitcoin pagination geometry and neutral theme colors",async({page,isMobile})=>{
  for (const width of isMobile?[320,390]:[1440]) {
    await page.setViewportSize({width,height:820});
    await page.goto("/");
    for(const theme of ["dark","light"]) {
      const mode=page.locator(isMobile?".mobile-topbar":".topbar").getByRole("button",{name:"Przełącz motyw"});
      if(await page.locator(".shell").getAttribute("data-theme")!==theme)await mode.click();
      const groups=page.locator(".pulse-pages,.rail-pagination");
      await expect(groups).toHaveCount(5);
      const measured=await groups.evaluateAll(nodes=>nodes.map(el=>{
        const buttons=Array.from(el.querySelectorAll("button"));
        const active=buttons.find(btn=>["aria-pressed","aria-current"].some(a=>btn.getAttribute(a)==="true"))!;
        const dot=(button:HTMLButtonElement)=>{
          const span=button.querySelector("span")!, s=getComputedStyle(span), r=span.getBoundingClientRect();
          return [s.width,s.height,s.borderRadius,s.transform,s.backgroundColor,r.width,r.height];
        };
        return {active:dot(active),inactive:dot(buttons.find(btn=>btn!==active)!),
          pitch:buttons[1]!.getBoundingClientRect().x-buttons[0]!.getBoundingClientRect().x};
      }));
      for(const row of measured){
        expect(row.active).toEqual(["18px","6px","999px","none",
          theme==="light"?"rgb(0, 0, 0)":"rgb(255, 255, 255)",18,6]);
        expect(row.inactive).toEqual(measured[0]!.inactive);
        expect(row.inactive.slice(0,4)).toEqual(["6px","6px","999px","none"]);
        expect(row.pitch).toBeCloseTo(measured[0]!.pitch,0);
      }
    }
  }
});

test("the upper toolbar is transparent, not the controls, dock or full-screen search",async({page,isMobile})=>{
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto("/");
  const shell=page.locator(".shell");
  const bar=page.locator(isMobile?".mobile-topbar":".topbar");
  const read=()=>bar.evaluate(el=>{
    const backgrounds=[undefined,"::before","::after"].map(pseudo=>{
      const s=getComputedStyle(el,pseudo);
      return [s.backgroundColor,s.backgroundImage,s.boxShadow,s.backdropFilter];
    });
    const ctrl=el.querySelector<HTMLElement>('[aria-label="Przełącz motyw"]')!;
    return {backgrounds,control:getComputedStyle(ctrl).backgroundColor};
  });
  const clear=async()=>{
    const paint=await read();
    expect(paint.backgrounds).toEqual(Array(3).fill(["rgba(0, 0, 0, 0)","none","none","none"]));
    expect(paint.control).not.toBe("rgba(0, 0, 0, 0)");
  };
  const top=(value:number)=>isMobile?page.locator(".workspace-scroll").evaluate((el,n)=>el.scrollTo(0,n),value):
    page.evaluate(n=>window.scrollTo(0,n),value);
  for(const theme of ["dark","light"]){
    if(await shell.getAttribute("data-theme")!==theme)
      await bar.getByRole("button",{name:"Przełącz motyw"}).click();
    await top(0);
    await expect(shell).toHaveAttribute("data-header","expanded");
    await clear();
    const rail=page.locator(".workspace-left-rail");
    const shift=()=>page.locator(".workspace-panel").evaluate(e=>new DOMMatrixReadOnly(getComputedStyle(e).transform).m42);
    if (!isMobile) await expect.poll(shift).toBe(0);
    const start=isMobile?null:await rail.boundingBox();
    await top(180);
    await expect(shell).toHaveAttribute("data-header","compact");
    await clear();
    if(isMobile){
      const dock=page.locator(".phone-nav");
      const [before,control]=await Promise.all([dock.boundingBox(),dock.evaluate(e=>getComputedStyle(e).backgroundColor)]);
      expect(control).not.toBe("rgba(0, 0, 0, 0)");
      await bar.getByRole("button",{name:"Wyszukaj instrument"}).tap();
      const dialog=page.getByRole("dialog",{name:"Wyszukiwanie instrumentów"});
      await expect(dialog.getByRole("combobox")).toBeFocused();
      expect(await dialog.evaluate(el=>getComputedStyle(el).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
      await page.keyboard.press("Escape");
      expect(await dock.boundingBox()).toEqual(before);
      await clear();
    }else{
      await expect.poll(shift).toBe(-16);
      expect(await rail.boundingBox()).toEqual({...start!,y:start!.y-16});
    }
  }
});

test("ordinary surfaces have no strokes; editorial skins, controls and focus remain",async({page,isMobile})=>{
  await page.goto("/");
  const bar=page.locator(isMobile?".mobile-topbar":".topbar");
  const themeToggle=bar.getByRole("button",{name:"Przełącz motyw"});
  const shell=page.locator(".shell");
  const clear="rgba(0, 0, 0, 0)";
  for(const theme of ["dark","light"]){
    if(await shell.getAttribute("data-theme")!==theme)await themeToggle.click();
    await expect(shell).toHaveAttribute("data-theme",theme);
    for(const selector of [".workspace-panel",".dashboard-account-tile",".graph",...(isMobile?[]:[".workspace-left-rail",".workspace-context .card"])]){
      const surface=page.locator(selector).first();
      await expect(surface).toBeAttached();
      const visibleStrokes=await surface.evaluate((el,noColor)=>{
        const s=getComputedStyle(el);
        return ["top","right","bottom","left"].filter(edge=>
          parseFloat(s.getPropertyValue("border-"+edge+"-width"))>0 &&
          s.getPropertyValue("border-"+edge+"-color")!==noColor);
      },clear);
      expect(visibleStrokes,selector).toEqual([]);
    }
    const pulse=page.locator(".pulse-card").first();
    await expect(pulse).toHaveCSS("border-top-width","0px");
    for(const selector of [".workflow-card",
      '[data-rail="ring"] .insight','[data-rail="discover"] .insight','[data-rail="news"] .insight']){
      const card=page.locator(selector).first();
      await expect(card).toBeAttached();
      const [width,color,shadow]=await card.evaluate(el=>{
        const s=getComputedStyle(el);
        return [s.borderTopWidth,s.borderTopColor,s.boxShadow];
      });
      expect(width,selector).toBe("1px");
      expect(color,selector).not.toBe(clear);
      expect(shadow,selector).not.toBe("none");
    }
    const navStroke=await themeToggle.evaluate(el=>getComputedStyle(el).borderTopColor);
    expect(navStroke).not.toBe(clear);
    const track=page.locator('[data-rail="ring"] .insights-track');
    await page.keyboard.press("Tab");
    await track.evaluate(el=>el.focus({preventScroll:true}));
    await expect(track).toBeFocused();
    expect(await track.evaluate(el=>getComputedStyle(el).outlineStyle)).toBe("solid");
    await track.evaluate(el=>el.blur());
  }
});

test("uses portfolio typography and a native slide rail without replacing simulated quotes",async({page,isMobile,context})=>{
  const errors:string[]=[];
  page.on("pageerror",error=>errors.push(error.message));
  // Simulation works with zero outbound data and without a trade server.
  await page.route(/https?:\/\//,route=>new URL(route.request().url()).hostname==="127.0.0.1" &&
    route.request().method()==="GET" ? route.continue() : route.abort());
  if(isMobile)await page.setViewportSize({width:320,height:780});
  await page.goto("/");
  const heading=page.locator(".workspace-heading h1");
  const lead=page.locator(".workspace-heading-copy");
  await expect(heading).toHaveText("Przegląd rynku");
  await expect(heading).toHaveCSS("font-weight","550");
  const leading=await lead.evaluate(el=>{const style=getComputedStyle(el);return parseFloat(style.lineHeight)/parseFloat(style.fontSize);});
  expect(leading).toBeCloseTo(1.55,2);
  const type=await heading.evaluate(el=>({font:getComputedStyle(el).fontFamily,size:parseFloat(getComputedStyle(el).fontSize)}));
  expect(type.font).toContain("Inter Variable");
  expect(type.size).toBeGreaterThanOrEqual(42);
  expect(type.size).toBeLessThanOrEqual(92);
  const pulse=page.locator(".market-pulse");
  await expect(pulse).toContainText("Symulacja · dane syntetyczne");
  const track=pulse.locator("#pulse-track");
  await expect(track).toHaveCSS("scroll-snap-type","x mandatory");
  await expect(track.locator(".pulse-slide")).toHaveCount(8);
  const dots=pulse.locator(".pulse-pages button");
  const pressed=(i:number)=>expect(dots.nth(i)).toHaveAttribute("aria-pressed","true");
  await dots.nth(1).click();
  await pressed(1);
  await track.evaluate(el=>el.focus({preventScroll:true}));
  await page.keyboard.press("End");await pressed(7);
  await page.keyboard.press("Home");await pressed(0);
  await expect(pulse.getByRole("link",{name:/Zobacz wykres/}).first()).toHaveAttribute("href",/^\/rynki\/BTCUSDT/);
  if(isMobile){
    await track.scrollIntoViewIfNeeded();
    const box=(await track.boundingBox())!;
    const cdp=await context.newCDPSession(page);
    const x=box.x+box.width*.85,y=box.y+Math.min(box.height/2,120);
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
    for(let i=1;i<=9;i++){
      await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x-22*i,y}]});
      await page.waitForTimeout(20);
    }
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await pressed(1);
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(()=>document.documentElement.clientWidth));
  const nav=page.locator(isMobile?".phone-nav":".workspace-left-rail");
  await nav.locator('a[href^="/analityka"]').first().click();
  await expect(heading).toHaveText("Analityka");
  await expect(heading).toHaveCSS("font-weight","550");
  expect(errors).toEqual([]);
});
