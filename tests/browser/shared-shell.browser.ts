import { expect, test, type Page } from "@playwright/test";

const selectors = [
  ".workspace-page-frame",".workspace-panel",".workspace-left-rail",
  ".workspace-scroll",".workspace-heading","h1",".workspace-main",".workspace-context",".workspace-frame-lip",
];

async function capture(page: Page) {
  await page.evaluate(selectors => {
    const probe=window as Window & { shellElements?: Element[]; initialLeft?: readonly number[] };
    probe.shellElements =
      selectors.map(selector => {
        const nodes = document.querySelectorAll(selector);
        if (nodes.length !== 1) throw Error(selector + ": " + nodes.length);
        return nodes[0];
      });
    const left=document.querySelector(".workspace-left-rail")!.getBoundingClientRect();
    probe.initialLeft = [left.x,left.y];
  },selectors);
}
async function sameShell(page: Page) {
  expect(await page.evaluate(selectors => {
    const probe=window as Window & { shellElements?: Element[]; initialLeft?: readonly number[] };
    const initial=probe.shellElements!;
    const left=initial[2].getBoundingClientRect();
    if (left.x!==probe.initialLeft?.[0] || left.y!==probe.initialLeft?.[1])return false;
    return selectors.every((selector,index) => {
      const nodes = document.querySelectorAll(selector);
      return nodes.length === 1 && nodes[0] === initial[index];
    });
  },selectors)).toBe(true);
}
test("every SPA view mounts one persistent workspace and preserves route data", async ({page,isMobile}) => {
  const errors: string[]=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto("/?uklad=obecny");
  await expect(page.getByRole("heading",{level:1})).toHaveText("Przegląd rynku");
  expect(await page.evaluate(()=>document.activeElement?.tagName)).toBe("BODY");
  await capture(page);
  const nav = page.getByRole("navigation",{name:isMobile ? "Nawigacja mobilna" : "Nawigacja przestrzeni",exact:true});
  await nav.getByRole("link",{name:"Analityka",exact:true}).click();
  await expect(page.getByRole("heading",{level:1})).toHaveText("Analityka");
  await expect(page.getByRole("heading",{level:1})).toBeFocused();
  await sameShell(page);
  await nav.getByRole("link",{name:"Czat",exact:true}).click();
  await expect(page.getByRole("heading",{level:1})).toHaveText("Czat");
  await sameShell(page);
  const chat=page.getByRole("textbox",{name:"Pytanie do przewodnika"});
  await chat.fill("szkic");
  await nav.getByRole("link",{name:"Zlecenia",exact:true}).click();
  await expect(page.getByRole("heading",{level:1})).toHaveText("Zlecenia");
  await sameShell(page);
  await page.goBack();
  await expect(chat).toHaveValue("szkic");
  await sameShell(page);
  await nav.getByRole("link",{name:"Rynki",exact:true}).click();
  await expect(page.getByRole("heading",{level:1})).toHaveText("Rynki Krypto");
  await sameShell(page);
  await page.locator(".markets-list").getByRole("link").first().click();
  await expect(page).toHaveURL(/\/rynki\/[A-Z0-9]+$/);
  await expect(page.locator("canvas.worker-chart")).toHaveAttribute("data-visible-bars",/^[1-9]\d*$/);
  await sameShell(page);
  if(isMobile) {
    await expect(page.getByRole("heading",{level:1})).toHaveAttribute("id","market-sheet-title");
    await page.getByRole("button",{name:"Zamknij panel instrumentu"}).click();
  } else {
    await page.goBack();
  }
  await expect(page.getByRole("heading",{level:1})).toHaveText("Rynki Krypto");
  await sameShell(page);
  expect(errors).toEqual([]);
});

test("desktop short windows keep all left navigation actions reachable",async ({page,isMobile})=>{
  test.skip(isMobile,"responsive bottom navigation is covered separately");
  for (const height of [330,245]) {
    await page.setViewportSize({width:1200,height});
    await page.goto("/");
    const nav=page.getByRole("navigation",{name:"Nawigacja przestrzeni",exact:true});
    const rail=page.locator(".workspace-left-rail");
    await capture(page);
    for(const width of ["wide","icons"]) {
      await expect(page.locator(".shell")).toHaveAttribute("data-left-rail",width);
      for(const path of ["Rynki","Czat","Zlecenia","Analityka","Panel"]) {
        await nav.getByRole("link",{name:path,exact:true}).click();
        await sameShell(page);
      }
      await rail.getByRole("button").click();
    }
  }
});

test("the rounded desktop rim remains visible through real native scrolling",async({page,isMobile})=>{
  test.skip(isMobile,"phone scrolling remains covered by the dock and toolbar tests");
  await page.setViewportSize({width:1440,height:840});
  await page.goto("/");
  const nav=page.locator(".topbar");
  const read=()=>page.evaluate(()=>{
    const panel=document.querySelector<HTMLElement>(".workspace-panel")!;
    const lip=document.querySelector<HTMLElement>(".workspace-frame-lip")!;
    const scroller=document.querySelector<HTMLElement>(".workspace-scroll")!;
    const cap=getComputedStyle(lip,"::before"), frame=getComputedStyle(panel);
    const box=(selector:string)=>{
      const r=document.querySelector(selector)!.getBoundingClientRect();
      return [r.x,r.y,r.width];
    };
    return {
      top:window.scrollY, panelY:panel.getBoundingClientRect().top,
      bodyScroll:document.scrollingElement?.scrollTop, inner:scroller.scrollTop, overflow:getComputedStyle(scroller).overflowY,
      lip:box(".workspace-frame-lip"), left:box(".workspace-left-rail"), right:box(".workspace-context"),
      title:box(".workspace-heading")[1], radius:frame.borderTopLeftRadius,
      outline:frame.borderTopColor, strokes:[frame.borderTopWidth,frame.borderRightWidth,frame.boxShadow,frame.outlineStyle],
      cutouts:getComputedStyle(lip.querySelector("span")!).maskImage, cap:cap.backgroundColor,
      panelShift:new DOMMatrixReadOnly(frame.transform).m42,
      layoutHeight:panel.offsetHeight,
    };
  });
  const start=await read();
  expect(start).toMatchObject({top:0,inner:0,radius:"0px",outline:"rgba(0, 0, 0, 0)",strokes:["0px","0px","none","none"],
    cap:"rgba(0, 0, 0, 0)",overflow:"visible"});
  expect(start.cutouts.match(/radial-gradient/g)).toHaveLength(2);
  await page.mouse.move(650,430);
  for(const dy of [16,49,220,590,-310,-1200]){
    const before=(await read()).top;
    await page.mouse.wheel(0,dy);
    await expect.poll(async()=>Math.sign((await read()).top-before)).toBe(Math.sign(dy));
    const after=await read();
    expect(after.top).toBe(after.bodyScroll);
    expect(after.inner).toBe(0);
    for (const rail of ["lip","left","right"] as const) {
      expect(after[rail][0]).toBe(start[rail][0]);
      expect(after[rail][2]).toBe(start[rail][2]);
      expect(Math.abs(after[rail][1]-start[rail][1]-after.panelShift)).toBeLessThan(.25);
    }
    expect(Math.abs(after.title-(start.title-after.top+after.panelShift))).toBeLessThan(.25);
    expect(after.layoutHeight).toBe(start.layoutHeight);
    expect(after.panelY).toBeCloseTo(start.panelY-after.top+after.panelShift,0);
    expect(after.outline).toBe(start.outline);
  }
  await expect.poll(async()=>(await nav.boundingBox())!.height).toBe(72);
  await page.mouse.wheel(0,290);
  await expect.poll(async()=>(await nav.boundingBox())!.height).toBe(56);
  const compact = await read();
  expect(compact.panelShift).toBe(-16);
  await page.mouse.wheel(0,200);
  await expect.poll(async()=>(await read()).top).toBeGreaterThan(compact.top);
  const deeper = await read();
  for (const rail of ["lip","left","right"] as const) expect(deeper[rail]).toEqual(compact[rail]);
  await nav.getByRole("combobox").evaluate(el=>el.focus({preventScroll:true}));
  await expect(nav.getByRole("combobox")).toBeFocused();
  expect((await read()).top).toBeGreaterThan(20);
});

test("mobile workspace scrolls directly behind the dock with no fixed blank strip",async({page,context,isMobile})=>{
  test.skip(!isMobile,"mobile dock and safe area");
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.route("**/api/paper/events",route=>route.fulfill({status:401,json:{}}));
  const shell=page.locator(".shell"), scroll=page.locator(".workspace-scroll"), bar=page.locator(".mobile-topbar");
  const button=bar.getByRole("button",{name:"Wyszukaj instrument"});
  const dialog=page.getByRole("dialog",{name:"Wyszukiwanie instrumentów"});
  const read=()=>page.evaluate(()=>{
    const panel=document.querySelector<HTMLElement>(".workspace-panel")!;
    const sc=document.querySelector<HTMLElement>(".workspace-scroll")!;
    const nav=document.querySelector<HTMLElement>(".phone-nav")!;
    const nb=nav.getBoundingClientRect(), sb=sc.getBoundingClientRect();
    const under=document.elementFromPoint(innerWidth/2,nb.top-2);
    return {gap:nb.top-sb.bottom, padding:getComputedStyle(panel).paddingBottom,
      inset:getComputedStyle(nav).paddingBottom, clearance:getComputedStyle(sc).scrollPaddingBottom,
      scrollOwnsBoundary:!!under?.closest(".workspace-scroll"), hasModal:document.querySelectorAll("dialog:modal").length, position:sc.scrollTop};
  });
  const lastControl=page.locator(".tl-diagnostics-summary");
  const checkLastControl=async()=>{
    await scroll.evaluate(el=>el.scrollTo(0,el.scrollHeight));
    await expect.poll(()=>scroll.evaluate(el=>el.scrollHeight-el.scrollTop-el.clientHeight)).toBeLessThan(2);
    const final=await lastControl.boundingBox(), dock=await page.locator(".phone-nav").boundingBox();
    expect(final?.y).toBeGreaterThan(0);
    expect(final!.y+final!.height).toBeLessThanOrEqual(dock!.y-6);
    await lastControl.tap();
    await expect(page.locator(".tl-diagnostics")).toHaveAttribute("open","");
    await lastControl.tap();
    await expect(page.locator(".tl-diagnostics")).not.toHaveAttribute("open","");
  };
  const cdp=await context.newCDPSession(page);
  for (const width of [320,390]) {
    const height=650;
    await page.setViewportSize({width,height});
    await page.goto("/");
    const gauge=(expectedInset:number)=>expect.poll(read).toEqual(expect.objectContaining({
      gap:-(69+expectedInset), padding:"0px", inset:(7+expectedInset)+"px", clearance:(76+expectedInset)+"px",
      scrollOwnsBoundary:true, hasModal:0,
    }));
    await gauge(0);
    const x=Math.round(width*.48), y=450;
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
    for(let i=1;i<=12;i++){
      await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:y-18*i}]});
      await page.waitForTimeout(17);
    }
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await expect(shell).toHaveAttribute("data-header","compact");
    await gauge(0);
    expect((await read()).position).toBeGreaterThan(45);
    await checkLastControl();
    await gauge(0);
    await button.tap();
    await expect(dialog.getByRole("combobox")).toBeFocused();
    await page.setViewportSize({width,height:440});
    await page.keyboard.press("Escape");
    await page.setViewportSize({width,height});
    await expect(button).toBeFocused();
    await gauge(0);
    // Browser emulation does not set Android/iOS environmental safe areas;
    // inject a 24 px simulated system inset into the same CSS variable.
    await shell.evaluate(el=>(el as HTMLElement).style.setProperty("--mobile-nav-inset","24px"));
    await gauge(24);
    await checkLastControl();
    await bar.getByRole("button",{name:"Przełącz motyw"}).tap();
    await expect(shell).toHaveAttribute("data-theme","light");
    await scroll.evaluate(el=>el.scrollTo(0,0));
    await expect(shell).toHaveAttribute("data-header","expanded");
    await gauge(24);
  }
});
