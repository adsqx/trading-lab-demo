const assert = require('node:assert/strict');
const { chromium, devices, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
let base, localApi;

function readOrigin(child) {
  return new Promise((resolve, reject) => {
    const stop = setTimeout(() => reject(new Error('Paper smoke fixture did not start')), 10_000);
    let output = '';
    function consume(chunk) {
      output += chunk;
      const match = output.match(/^PAPER_SMOKE_ORIGIN=(http:\/\/127\.0\.0\.1:\d+)$/m);
      if (match) { cleanup(); resolve(match[1]); }
    }
    function failed(error) { cleanup(); reject(error); }
    function exited(code) { failed(new Error('Paper smoke fixture exited: '+code)); }
    function cleanup() {
      clearTimeout(stop);
      child.stdout.off('data',consume);
      child.removeListener('error',failed);
      child.removeListener('exit',exited);
    }
    child.stdout.on('data',consume);
    child.once('error',failed);
    child.once('exit',exited);
  });
}
const orders = [], livePosts = [], appErrors = [];
let loseAck = true;
const panel = page => page.getByRole('region',{name:'Portfel testowy'});
async function read(page) {
  return page.evaluate(async ()=>(await (await fetch('/api/paper/session')).json()).portfolio);
}
async function ready(page,balance) {
  await expect(panel(page).getByText(balance+' USDT',{exact:true})).toBeVisible();
  await expect(panel(page).getByText('Połączono',{exact:true})).toBeVisible();
}
async function handoff(page, side) {
  await page.goto(base+'/rynki/ETHUSDT?uklad=obecny');
  const group = page.getByRole('group',{name:'Symulowane zlecenia'});
  await group.getByRole('link',{name:side+' w symulacji'}).tap();
  await expect(page).toHaveURL(/\/zlecenia\?.*papier=ETHUSDT/);
  await expect(panel(page).getByLabel('Instrument',{exact:true})).toHaveValue('ETHUSDT');
  await expect(panel(page).getByRole('button',{name:side,exact:true})).toHaveAttribute('aria-pressed','true');
}
async function submit(page,side,qty) {
  const box=panel(page);
  await box.getByLabel('Ilość w jednostkach instrumentu').fill(qty);
  const old=orders.length;
  await box.getByRole('button',{name:side==='buy'?'Sprawdź kupno':'Sprawdź sprzedaż'}).tap();
  assert.equal(orders.length,old,'preview must not POST');
  await page.getByRole('dialog').getByRole('button',{name:'Potwierdź symulację'}).tap();
}
(async()=>{
  const scratch = await mkdtemp(join(tmpdir(),'trading-lab-paper-smoke-'));
  const child = spawn(process.env.PAPER_SMOKE_BUN || 'bun',[join(__dirname,'paper-smoke-fixture.ts')],{
    env:{...process.env,TRADING_LAB_PAPER_SMOKE_DB:join(scratch,'fixture.sqlite'),
      TRADING_LAB_PAPER_SMOKE_DIST:resolve(process.env.PAPER_SMOKE_DIST || 'dist')},
    stdio:['ignore','pipe','inherit'],
  });
  const exit = new Promise(resolve => {
    child.once('exit',resolve);
    child.once('error',resolve);
  });
  let browser;
  try {
    base = await readOrigin(child);
    localApi = base+'/api/paper/';
    browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
    const context=await browser.newContext({...devices['Pixel 7']});
    context.on('request',request=>{
      if (request.method()==='POST' && request.url()!==localApi+'orders') livePosts.push(request.url());
    });
    await context.route('**/*',async route=>{
      const req=route.request();
      if (!req.url().startsWith(base+'/')) return route.abort();
      if (req.url()===localApi+'orders' && req.method()==='POST') {
        const saved={body:req.postDataJSON()};
        orders.push(saved);
        const response=await route.fetch();
        saved.status=response.status();
        saved.result=await response.json();
        if (loseAck) {
          loseAck=false;
          return route.abort('connectionreset');
        }
        return route.fulfill({response});
      }
      return route.continue();
    });
    await context.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
    const a=await context.newPage(), b=await context.newPage(), home=await context.newPage();
    for(const page of [a,b,home]) page.on('pageerror',err=>appErrors.push(String(err)));
    const homeApi=[];
    home.on('request',req=>{
      if(req.url().startsWith(localApi))homeApi.push(req.method()+' '+req.url().slice(localApi.length));
    });
    const badge=home.locator('.mobile-topbar .workspace-account-badge');
    const activity=home.getByRole('region',{name:'Portfel i aktywność'});
    await home.goto(base+'/');
    await expect(badge).toContainText('Niedostępne');
    assert.deepEqual(homeApi,['GET events'],'Dashboard must not initialize a new portfolio');

    await handoff(a,'Kup'); await ready(a,'10000');
    await b.goto(base+'/zlecenia'); await ready(b,'10000');
    await home.reload();
    await expect(badge).toContainText(/10\s?000 USDT/);
    assert.deepEqual(homeApi,['GET events','GET events'],'Reload must reuse the signed session through SSE');
    const before = await read(b);
    await submit(a,'buy','1');
    await expect(panel(a).getByRole('alert')).toContainText('Nie ma potwierdzenia zapisu');
    await ready(b,'7000');
    await expect(badge).toContainText(/7\s?000 USDT/);
    await expect(activity).toContainText('Kupno · ETHUSDT');
    assert.deepEqual(homeApi,['GET events','GET events'],'One existing SSE stream must update the visible Dashboard');
    await expect(panel(b).getByText('Kupno · ETHUSDT',{exact:true})).toHaveCount(1);
    const committed = await read(b);
    assert.equal(committed.version,before.version+1);
    assert.equal(orders[0].status,201);
    assert.equal(orders[0].result.replayed,false);
    console.log('BUY real Bun/SQLite transaction and second-tab SSE succeeded despite dropped acknowledgement', committed.version);

    await a.reload(); await ready(a,'7000');
    await panel(a).getByRole('button',{name:'Ponów to samo zlecenie'}).tap();
    await expect(panel(a).getByRole('status')).toContainText('Zapisano w symulacji');
    assert.deepEqual(orders[1].body, orders[0].body);
    assert.equal(orders[1].status,200);
    assert.equal(orders[1].result.replayed,true);
    assert.equal(orders[1].result.fill.id,orders[0].result.fill.id);
    assert.equal((await read(a)).version,committed.version);
    console.log('Reload/retry reuses exact key and fill ID, one persisted execution');

    await handoff(a,'Sprzedaj'); await ready(a,'7000');
    await submit(a,'sell','0,4');
    await expect(panel(a).getByRole('status')).toContainText('Zapisano w symulacji');
    await ready(b,'8200');
    await expect(badge).toContainText(/8\s?200 USDT/);
    await expect(activity).toContainText('Sprzedaż · ETHUSDT');
    await home.reload();
    await expect(badge).toContainText(/8\s?200 USDT/);
    assert.deepEqual(homeApi,['GET events','GET events','GET events']);
    console.log('Dashboard updates over existing SSE and reloads without creating a session or submitting anything.');
    await expect(panel(b).getByText('Sprzedaż · ETHUSDT',{exact:true})).toHaveCount(1);
    const afterSale=await read(b);
    assert.equal(afterSale.version, 2);
    assert.equal(afterSale.positions[0].quantity,'0.6');
    assert.equal(afterSale.fills.length, 2);
    await b.reload();
    await ready(b,'8200');
    assert.deepEqual(await read(b),afterSale);
    console.log('SELL persisted expected 0.6 ETH / 8200 USDT; SSE and reload snapshot agree');

    await panel(a).getByRole('button',{name:'Kup',exact:true}).tap();
    await panel(a).getByLabel('Instrument',{exact:true}).selectOption('BTCUSDT');
    await submit(a,'buy','0.01');
    await expect(panel(a).getByRole('alert')).toContainText('Brak świeżej ceny');
    assert.equal(orders[3].result.error.code,'QUOTE_UNAVAILABLE');
    assert.deepEqual(await read(a),afterSale);
    assert.equal(orders.length,4);
    assert.deepEqual(livePosts,[]);
    assert.deepEqual(appErrors,[]);
    console.log('Stale fixture quote refused without ledger change, no exchange submissions or browser errors.');
  } finally {
    try { await browser?.close(); }
    finally {
      if (child.exitCode === null && child.pid) child.kill();
      await exit;
      await rm(scratch,{recursive:true,force:true});
    }
  }
})().catch(err=>{console.error(err); process.exitCode=1;});
