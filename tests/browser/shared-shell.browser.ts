import { expect, test, type Page } from "@playwright/test";

const selectors = [
  ".workspace-page-frame",".workspace-panel",".workspace-left-rail",
  ".workspace-scroll",".workspace-heading","h1",".workspace-main",".workspace-context",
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
  await expect(page).toHaveURL(/\/rynki\/[A-Z0-9]+\?/);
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
