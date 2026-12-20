import { pulseRanking } from "./market-queries";
import { ActionLink } from "./controls";
import { For, Show } from "solid-js";
import { createSnapNavigation } from "./snap-navigation";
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
const color=(n:unknown)=>num(n)>0?"positive":num(n)<0?"negative":"";
export function MarketPulse(props:MarketPulseProps){
  const summary:Summary={
    ...pulseRanking(quotes,new Set(props.symbols),props.favorites),
    btc:quotes.get("BTCUSDT"),eth:quotes.get("ETHUSDT"),
    btcTrace:traces.get("BTCUSDT"),ethTrace:traces.get("ETHUSDT"),
  };
  const nav=createSnapNavigation("pulse",()=>cover.length);
  const data=()=>summary;
  const spread=()=>{const bid=num(props.book.bid),ask=num(props.book.ask);return Number.isFinite(bid)&&Number.isFinite(ask)&&ask>=bid?ask-bid:NaN;};
  return <section class="market-pulse portfolio-pulse" aria-labelledby="market-pulse-title">
    <div class="pulse-heading"><div><h2 id="market-pulse-title">Puls rynku</h2><p>Symulacja · dane syntetyczne</p></div></div>
    <ul class="pulse-track" id="pulse-track" tabindex="0" aria-label="Karty z danymi rynku" ref={nav.ref} onKeyDown={nav.onKey}>
      <For each={cover}>{(card,idx)=>{
        const i=idx();
        const ticker=()=>i===0?data().btc:data().eth;
        const path=()=>sparkPath((i===0?data().btcTrace:data().ethTrace)??[]);
        const leaders=()=>i===2?data().up:i===3?data().down:i===4?data().volume:data().watch;
        return <li class="pulse-slide" data-palette={i}>
        <span class="rail-probe" data-rail-probe={i} aria-hidden="true"/>
        <article class="pulse-card"><div class="pulse-caption"><span class="pulse-label">{card.tag}</span></div>
          <h3>{card.name}</h3>
          <p>{i===6&&props.sampleFavorites?"Przykładowa lista":i===7?props.selected:card.hint}</p>
        <Show when={i<2}>
          <div class="pulse-number">{fmt(ticker()?.price)} <small>USDT</small><Show when={path()}><svg viewBox="0 0 84 28" aria-hidden="true"><path d={path()} fill="none" stroke="currentColor" stroke-width="2"/></svg></Show></div>
          <ActionLink class="pulse-link" href={props.href(marketPath(i===0?"BTCUSDT":"ETHUSDT"))} onClick={e=>props.open(e,marketPath(i===0?"BTCUSDT":"ETHUSDT"))}>
            Zobacz wykres <b class={color(ticker()?.change)}>{pct(ticker()?.change)}</b>
          </ActionLink>
        </Show>
        <Show when={[2,3,4,6].includes(i)}>
          <ul class="pulse-rows"><For each={leaders()} fallback={<li><span>{data().count?"Brak pasujących notowań":"Czekam na notowania"}</span></li>}>{q=><li><a href={props.href(marketPath(q.symbol))} onClick={e=>props.open(e,marketPath(q.symbol))}>{q.symbol}</a><b class={i===4?"":color(q.change)}>{i===4?fmt(q.quoteVolume,0):pct(q.change)}</b></li>}</For></ul>
        </Show>
        <Show when={i===5}>
          <ul class="pulse-rows"><li><span>Rośnie</span><b class="positive">{data().count?data().rising:"—"}</b></li><li><span>Spada</span><b class="negative">{data().count?data().falling:"—"}</b></li><li><span>Bez zmian</span><b>{data().count?data().flat:"—"}</b></li></ul>
        </Show>
        <Show when={i===7}>
          <ul class="pulse-rows"><li><span>Spread</span><b>{fmt(spread())}</b></li><li><span>Cena mark</span><b>{fmt(props.book.mark)}</b></li><li><span>Funding</span><b>{pct(num(props.book.funding)*100)}</b></li></ul>
        </Show>
      </article></li>;
      }}</For>
    </ul>
    <div class="pulse-controls">
      <span class="pulse-index" aria-live="polite">{String(nav.selected()+1).padStart(2,"0")} / {String(cover.length).padStart(2,"0")}</span>
      <div class="pulse-pages" role="group" aria-label="Wybór karty"><For each={cover}>{(card,i)=><button type="button" aria-controls="pulse-track" aria-label={card.name} aria-pressed={i()===nav.selected()} onClick={()=>nav.select(i())}><span/></button>}</For></div>
      <div class="pulse-arrows" aria-label="Nawigacja po kartach">
        <button type="button" aria-label="Poprzednia karta" aria-controls="pulse-track" disabled={!nav.selected()} onClick={()=>nav.select(nav.selected()-1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg></button>
        <button type="button" aria-label="Następna karta" aria-controls="pulse-track" disabled={nav.selected()===cover.length-1} onClick={()=>nav.select(nav.selected()+1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 6 6 6-6 6"/></svg></button>
      </div>
    </div>
  </section>;
}
