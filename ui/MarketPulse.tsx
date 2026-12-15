import { pulseRanking } from "./market-queries";
import { ActionLink, ActionSurface } from "./controls";
import { For, Show, onCleanup } from "solid-js";
import { createSolidStore } from "@adsq/solid-signal-store";
import { quotes, traces, type Quote } from "./simulator";
import { marketPath } from "./market-route";
import { sparkPath } from "./sparkline";

type Ticker = Quote & { quoteVolume?: string };
type Summary={btcTrace?:number[];ethTrace?:number[];btc?:Ticker;eth?:Ticker;up:Ticker[];down:Ticker[];volume:Ticker[];rising:number;falling:number;flat:number;count:number;watch:Ticker[]};
type MarketPulseProps={
  symbols:readonly string[];
  favorites:readonly string[];
  sampleFavorites?:boolean;
  selected:string;
  book: { bid?:unknown; ask?:unknown; mark?:unknown; funding?:unknown };
  href:(path:string)=>string;
  open:(e:MouseEvent,path:string)=>void;
};
const cover=[
  {name:"Bitcoin",hint:"BTC / USDT",tag:"01 · KURS"},
  {name:"Ethereum",hint:"ETH / USDT",tag:"02 · KURS"},
  {name:"Największe wzrosty",hint:"Zmiana 24 h",tag:"03 · MOMENTUM"},
  {name:"Największe spadki",hint:"Zmiana 24 h",tag:"04 · MOMENTUM"},
  {name:"Największy obrót",hint:"Pary rozliczane w USDT",tag:"05 · OBRÓT"},
  {name:"Szerokość rynku",hint:"Wśród odebranych notowań",tag:"06 · RYNEK"},
  {name:"Obserwowane",hint:"Przypięte instrumenty",tag:"07 · LISTA"},
  {name:"Rynek z bliska",hint:"Księga i kontrakt",tag:"08 · SZCZEGÓŁY"},
] as const;
const num=(x:unknown)=>x==null||x===""?NaN:Number(x);
const formats=[0,2,8].map(n=>new Intl.NumberFormat("pl-PL",{maximumFractionDigits:n}));
const fmt=(x:unknown,max=8)=>Number.isFinite(num(x))?formats[max===0?0:max===2?1:2]!.format(num(x)):"—";
const pct=(x:unknown)=>Number.isFinite(num(x))?`${num(x)>0?"+":""}${fmt(x,2)}%`:"—";
const wrap=(i:number)=>(i+cover.length)%cover.length;
const color=(n:unknown)=>num(n)>0?"positive":num(n)<0?"negative":"";
export function MarketPulse(props:MarketPulseProps){
  const summary:Summary={
    ...pulseRanking(quotes,new Set(props.symbols),props.favorites),
    btc:quotes.get("BTCUSDT"),eth:quotes.get("ETHUSDT"),
    btcTrace:traces.get("BTCUSDT"),ethTrace:traces.get("ETHUSDT"),
  };
  const state=createSolidStore({index:0},"market-pulse");
  const s=state.store;
  onCleanup(()=>state.destroy());
  const w=s.$draft;
  const switchTo=(i:number)=>{w.index=wrap(i);};
  const go=(delta:number)=>switchTo(s.index()+delta);
  const meta=()=>cover[s.index()]!;
  const data=()=>summary;
  const leaders=()=>s.index()===2?data().up:s.index()===3?data().down:s.index()===4?data().volume:data().watch;
  const path=()=>sparkPath((s.index()===0?data().btcTrace:data().ethTrace)??[]);
  const ticker=()=>s.index()===0?data().btc:data().eth;
  const spread=()=>{const bid=num(props.book.bid),ask=num(props.book.ask);return Number.isFinite(bid)&&Number.isFinite(ask)&&ask>=bid?ask-bid:NaN;};
  let touch:{x:number;y:number}|undefined;
  return <section class="market-pulse" aria-label="Puls rynku">
    <div class="pulse-heading"><div><h2>Puls <span>rynku</span></h2><p>Symulacja · dane syntetyczne</p></div><span class="pulse-index" aria-live="polite">{s.index()+1} / {cover.length}</span></div>
    <div class="pulse-fan" onTouchStart={e=>{const t=e.touches[0];touch=t?{x:t.clientX,y:t.clientY}:undefined;}} onTouchCancel={()=>{touch=undefined;}} onTouchEnd={e=>{
      const t=e.changedTouches[0];if(!touch||!t)return;
      const dx=t.clientX-touch.x,dy=t.clientY-touch.y;touch=undefined;
      if(Math.abs(dx)>=42&&Math.abs(dx)>Math.abs(dy)*1.25)go(dx<0?1:-1);
    }}>
      <ActionSurface type="button" class="pulse-peek pulse-prev" data-palette={wrap(s.index()-1)} aria-label={"Poprzednia karta: "+cover[wrap(s.index()-1)]!.name} onClick={()=>go(-1)}/>
      <ActionSurface type="button" class="pulse-peek pulse-next" data-palette={wrap(s.index()+1)} aria-label={"Następna karta: "+cover[wrap(s.index()+1)]!.name} onClick={()=>go(1)}/>
      <article class="pulse-card" data-palette={s.index()}><span class="pulse-orbit" aria-hidden="true"/>
        <span class="pulse-label">{meta().tag}</span><h3>{meta().name}</h3>
        <p>{s.index()===6&&props.sampleFavorites?"Przykładowa lista":s.index()===7?props.selected:meta().hint}</p>
        <Show when={s.index()<2}>
          <div class="pulse-number">{fmt(ticker()?.price)} <small>USDT</small><Show when={path()}><svg viewBox="0 0 84 28" aria-hidden="true"><path d={path()} fill="none" stroke="currentColor" stroke-width="2"/></svg></Show></div>
          <ActionLink class="pulse-link" href={props.href(marketPath(s.index()===0?"BTCUSDT":"ETHUSDT"))} onClick={e=>props.open(e,marketPath(s.index()===0?"BTCUSDT":"ETHUSDT"))}>
            Zobacz wykres <b class={color(ticker()?.change)}>{pct(ticker()?.change)}</b>
          </ActionLink>
        </Show>
        <Show when={[2,3,4,6].includes(s.index())}>
          <ul class="pulse-rows"><For each={leaders()} fallback={<li><span>{data().count?"Brak pasujących notowań":"Czekam na notowania"}</span></li>}>{q=><li><a href={props.href(marketPath(q.symbol))} onClick={e=>props.open(e,marketPath(q.symbol))}>{q.symbol}</a><b class={s.index()===4?"":color(q.change)}>{s.index()===4?fmt(q.quoteVolume,0):pct(q.change)}</b></li>}</For></ul>
        </Show>
        <Show when={s.index()===5}>
          <ul class="pulse-rows"><li><span>Rośnie</span><b class="positive">{data().count?data().rising:"—"}</b></li><li><span>Spada</span><b class="negative">{data().count?data().falling:"—"}</b></li><li><span>Bez zmian</span><b>{data().count?data().flat:"—"}</b></li></ul>
        </Show>
        <Show when={s.index()===7}>
          <ul class="pulse-rows"><li><span>Spread</span><b>{fmt(spread())}</b></li><li><span>Cena mark</span><b>{fmt(props.book.mark)}</b></li><li><span>Funding</span><b>{pct(num(props.book.funding)*100)}</b></li></ul>
        </Show>
      </article>
    </div>
    <div class="pulse-pages" role="group" aria-label="Wybór karty"><For each={cover}>{(card,i)=><ActionSurface type="button" aria-label={card.name} aria-pressed={i()===s.index()} onClick={()=>switchTo(i())}><span/></ActionSurface>}</For></div>
  </section>;
}
