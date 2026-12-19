import {expect, test} from "@playwright/test";

const p0 = {portfolioId:"fixture-paper",version:0,cash:"10000",currency:"USDT",positions:[],fills:[]};

test("paper panel is honest on static deployment and cannot submit trades",async({page})=>{
  const posts:string[] = [];
  page.on("request",r=>{if(r.method()==="POST")posts.push(r.url());});
  await page.goto("/zlecenia");
  const panel=page.getByRole("region",{name:"Portfel testowy"});
  await expect(panel.getByRole("status")).toContainText("potrzebny jest serwer Bun");
  await expect(panel.getByRole("button",{name:"Kup",exact:true})).toHaveCount(0);
  expect(posts).toEqual([]);
});

test("paper preview does not write, and a lost acknowledgement replays the same key",async({page})=>{
  const posts: Array<Record<string,unknown>> = [];
  const fill={id:"paper-1",symbol:"ETHUSDT",side:"buy",quantity:"1",price:"2500",notional:"2500",at:1700000000000,quoteAt:1700000000000,version:1,source:"fixture"};
  const p1={...p0,version:1,cash:"7500",positions:[{symbol:"ETHUSDT",quantity:"1",costBasis:"2500",realizedPnl:"0"}],fills:[fill]};
  let state: object = p0;
  await page.route("**/api/paper/session",route=>route.fulfill({json:{mode:"paper",portfolio:state}}));
  await page.route("**/api/paper/events",route=>route.fulfill({status:200,contentType:"text/event-stream",
    body:`id: 0\nevent: portfolio\ndata: ${JSON.stringify(p0)}\n\n`}));
  await page.route("**/api/paper/orders",async route=>{
    posts.push(route.request().postDataJSON());
    state=p1;
    if(posts.length===1)return route.abort("connectionreset");
    return route.fulfill({json:{fill,portfolio:p1,replayed:true}});
  });
  await page.goto("/zlecenia");
  const panel=page.getByRole("region",{name:"Portfel testowy"});
  await expect(panel.getByText("10000 USDT")).toBeVisible();
  await panel.getByLabel("Instrument",{exact:true}).selectOption("ETHUSDT");
  await panel.getByLabel("Ilość w jednostkach instrumentu").fill("1");
  await panel.getByRole("button",{name:"Sprawdź kupno"}).click();
  expect(posts).toHaveLength(0);
  const dialog=page.getByRole("dialog",{name:"Kupno · 1 ETHUSDT"});
  await expect(dialog.getByRole("heading")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(panel.getByRole("button",{name:"Sprawdź kupno"})).toBeFocused();
  expect(posts).toHaveLength(0);
  await panel.getByRole("button",{name:"Sprawdź kupno"}).click();
  await dialog.getByRole("button",{name:"Potwierdź symulację"}).click();
  await expect(panel.getByRole("alert")).toContainText("Nie ma potwierdzenia zapisu");
  await page.reload();
  await expect(panel.getByRole("alert")).toContainText("Nie ma potwierdzenia zapisu");
  await panel.getByRole("button",{name:"Ponów to samo zlecenie"}).click();
  await expect(panel.getByText("7500 USDT")).toBeVisible();
  expect(posts).toHaveLength(2);
  expect(posts[0]).toEqual(posts[1]);
  await page.reload();
  await expect(panel.getByText("7500 USDT")).toBeVisible();
  await expect(panel.getByText("Kupno · ETHUSDT",{exact:true})).toHaveCount(1);
  expect(posts).toHaveLength(2);
});

test("chart Buy/Sell opens one shared simulator with side and instrument chosen, without submitting",async({page})=>{
  const writes:string[] = [];
  page.on("request",r=>{if(r.method()==="POST")writes.push(r.url());});
  await page.route("**/api/paper/session",route=>route.fulfill({json:{mode:"paper",portfolio:p0}}));
  await page.route("**/api/paper/events",route=>route.fulfill({status:200,contentType:"text/event-stream",
    body:`id: 0\nevent: portfolio\ndata: ${JSON.stringify(p0)}\n\n`}));
  for(const [side,suffix] of [["Sprzedaj","sell"],["Kup","buy"]] as const){
    await page.goto("/rynki/SOLUSDT?uklad=obecny");
    const market=page.getByRole("group",{name:"Symulowane zlecenia"});
    await market.getByRole("link",{name:side+" w symulacji"}).click();
    await expect(page).toHaveURL(new RegExp("/zlecenia\\?papier=SOLUSDT.*kierunek="+suffix));
    const panel=page.getByRole("region",{name:"Portfel testowy"});
    await expect(panel.getByLabel("Instrument",{exact:true})).toHaveValue("SOLUSDT");
    await expect(panel.getByRole("button",{name:side,exact:true})).toHaveAttribute("aria-pressed","true");
    await expect(panel.getByLabel("Ilość w jednostkach instrumentu")).toHaveValue("");
  }
  expect(writes).toEqual([]);
});
