import { bySymbol, lastQuery, rankMarket, trendPoints, type Rank } from "./market-queries";
import { ActionLink, Button, SearchField, Select, Toggle } from "./controls";
import { For, Index, Show, createEffect, on, onCleanup, onMount } from "solid-js";
import { createSolidStore } from "@adsq/solid-signal-store";
import { createReplay, type AnalyticsData, type AnalyticsDays, type AnalyticsPoint } from "./analytics-source";
import { AnalyticsTabs, type AnalyticsView } from "./analytics-view";
import { PaperAnalytics, PaperAnalyticsContext } from "./paper/analytics";
import type { PaperWorkspaceAccount } from "./paper/workspace-account";
import { SummaryWidget } from "./SummaryWidget";
import "./analytics-page.css";

const format=new Intl.NumberFormat("pl-PL",{maximumFractionDigits:2});
const priceFormat=new Intl.NumberFormat("pl-PL",{maximumSignificantDigits:7});
const compact=new Intl.NumberFormat("pl-PL",{notation:"compact",maximumFractionDigits:1});
const clock=new Intl.DateTimeFormat("pl-PL",{dateStyle:"short",timeStyle:"short"});
const tick=new Intl.DateTimeFormat("pl-PL",{hour:"2-digit",minute:"2-digit"});
const dailyTick=new Intl.DateTimeFormat("pl-PL",{month:"numeric",day:"numeric"});
const num=(v:number|null|undefined,fmt=format)=>typeof v==="number"&&Number.isFinite(v)?fmt.format(v):"—";
const pct=(v:number|undefined)=>typeof v==="number"&&Number.isFinite(v)?(v>0?"+":"")+num(v)+"%":"—";
const searchLabels:Record<Rank,string>={gainers:"Zmiana ↓",losers:"Zmiana ↑",range:"Zakres ↓"};
const rankLabels:Record<Rank,string>={gainers:"Wzrosty",losers:"Spadki",range:"Największy zakres"};

function Metric(props:{label:string;value:string;detail:string;tone?:string}) {
 return <article class="analytics-metric"><span>{props.label}</span><strong class={props.tone}>{props.value}</strong><small>{props.detail}</small></article>;
}
function PriceTrend(props:{points:AnalyticsPoint[];label:string;theme:string;revision:string;valueFormat?:Intl.NumberFormat}) {
 let el!:HTMLCanvasElement;
 const prepare=lastQuery(trendPoints);
 const clean=()=>prepare(props.points);
 function draw(points:AnalyticsPoint[],theme:string,fmt:Intl.NumberFormat){
  const w=el.clientWidth,h=el.clientHeight;
  const ctx=el.getContext("2d");if(!ctx||w<1||h<1)return;
  const dpr=Math.min(2,devicePixelRatio||1);
  if(el.width!==Math.round(w*dpr))el.width=Math.round(w*dpr);
  if(el.height!==Math.round(h*dpr))el.height=Math.round(h*dpr);
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  if(points.length<2)return;
  const light=theme==="light", fg=light?"#5f5371":"#c4b8dc", line=light?"#6a36c3":"#ba94ff";
  const fill=ctx.createLinearGradient(0,12,0,h-26);
  fill.addColorStop(0,light?"#8b4ddb3d":"#ab78f549");fill.addColorStop(1,"transparent");
  const min=Math.min(...points.map(x=>x.price)),max=Math.max(...points.map(x=>x.price));
  const pad=max>min?(max-min)*.09:Math.max(Math.abs(min)*.003,.000001);
  const ceiling=max+pad,floor=min-pad;
  const latest=points.at(-1)!,earliest=points[0]!;
  const elapsed=Math.max(1,latest.time-earliest.time);
  ctx.font="11px system-ui";ctx.textAlign="left";
  const right=Math.max(56,Math.min(w*.38,Math.max(ctx.measureText(fmt.format(ceiling)).width,ctx.measureText(fmt.format(floor)).width)+12));
  const x=(t:number)=>6+(w-right-10)*(t-earliest.time)/elapsed;
  const y=(v:number)=>12+(h-38)*(ceiling-v)/(ceiling-floor);
  for(let i=0;i<4;i++){const value=ceiling-(ceiling-floor)*i/3, pos=y(value);ctx.strokeStyle=light?"#6c4a9226":"#bc9def33";ctx.beginPath();ctx.moveTo(6,pos);ctx.lineTo(w-right,pos);ctx.stroke();ctx.fillStyle=fg;ctx.fillText(fmt.format(value),w-right+5,pos+4,right-5);}
  const trace=()=>{points.forEach((p,i)=>{if(i===0)ctx.moveTo(x(p.time),y(p.price));else ctx.lineTo(x(p.time),y(p.price));});};
  ctx.beginPath();trace();ctx.lineTo(x(latest.time),h-26);ctx.lineTo(x(earliest.time),h-26);ctx.closePath();ctx.fillStyle=fill;ctx.fill();
  ctx.beginPath();trace();ctx.lineWidth=2;ctx.strokeStyle=line;ctx.stroke();
  const axisTick=elapsed>86_400_000?dailyTick:tick;
  ctx.fillStyle=fg;ctx.fillText(axisTick.format(earliest.time),6,h-6);
  ctx.textAlign="right";ctx.fillText(axisTick.format(latest.time),w-right,h-6);
 }
 onMount(()=>{
  const paint=()=>draw(clean(),props.theme,props.valueFormat??priceFormat);
  const resize=new ResizeObserver(paint);resize.observe(el);
  const update=new MutationObserver(paint);update.observe(el,{attributes:true,attributeFilter:["data-revision","data-theme"]});
  paint();onCleanup(()=>{resize.disconnect();update.disconnect();});
 });
 return <div class="analytics-chart-wrap">
  <canvas ref={el} data-theme={props.theme} data-revision={props.revision} class="analytics-trend" role="img" aria-label={props.label+(clean().length>=2?": od "+num(clean()[0]?.price,props.valueFormat??priceFormat)+" do "+num(clean().at(-1)?.price,props.valueFormat??priceFormat):": brak wystarczających danych")}/>
  <Show when={clean().length<2}><p role="status">Za mało danych, żeby narysować wykres.</p></Show>
 </div>;
}

export function createAnalyticsWorkspace(active: () => boolean, options: readonly string[]) {
 const replay = createReplay();
 const state = createSolidStore<{
   data: AnalyticsData; period: AnalyticsDays; symbol: string;
   queryText: string; rank: Rank; paused: boolean; tab: AnalyticsView;
 }>({
   data: replay.read("BTCUSDT", 1), period: 1, symbol: "BTCUSDT",
   queryText: "", rank: "gainers", paused: false, tab: "market",
 }, "trading-analytics");
 const s = state.store;
 const draft = s.$draft;

 function refresh(symbol = s.symbol(), days = s.period()) {
   draft.data = replay.read(symbol, days);
 }
 function advance() {
   replay.advance();
   refresh();
 }
 createEffect(on(() => active() && s.tab() === "market", enabled => {
   if (!enabled) return;
   const timer = window.setInterval(() => {
     if (!document.hidden && !s.paused()) advance();
   }, 1000);
   onCleanup(() => window.clearInterval(timer));
 }));
 onCleanup(() => state.destroy());
 const result=()=>{const d=s.data();return d?.symbol===s.symbol()&&d.days===s.period()?d:null;};
 const market=()=>result()?.market??[];
 const select=lastQuery((data:AnalyticsData|null)=>data?bySymbol(data.market,data.symbol):undefined);
 const selected=()=>select(result());
 const history=()=>result()?.history??[];
 const revision=()=>s.symbol()+":"+s.period()+":"+(result()?.updatedAt??"loading");
 const rows=()=>rankMarket(market(),s.rank(),s.queryText());
 function setPeriod(days:AnalyticsDays){if(s.period()!==days){draft.period=days;void refresh(s.symbol(),days);}}
 function setSymbol(symbol:string){if(options.includes(symbol)&&s.symbol()!==symbol){draft.symbol=symbol;void refresh(symbol,s.period());}}
 const pnlTone=(x:number|null|undefined)=>x==null?"":x>0?"gain":x<0?"loss":"";
 return {s,draft,refresh,advance,replay,options,market,selected,history,revision,rows,setPeriod,setSymbol,pnlTone};
}
export type AnalyticsWorkspace = ReturnType<typeof createAnalyticsWorkspace>;
function MarketReplayWidgets(props:{model:AnalyticsWorkspace;theme:string;instrumentHref:(symbol:string)=>string;open:(e:MouseEvent,symbol:string)=>void}) {
 const {s,draft,refresh,advance,replay,options,market,selected,history,revision,rows,setPeriod,setSymbol,pnlTone}=props.model;
 return <>
  <div class="analytics-controls">
   <div class="analytics-actions">
    <label>Instrument <Select value={s.symbol()} onChange={e=>setSymbol(e.currentTarget.value)}><For each={options}>{symbol=><option value={symbol}>{symbol}</option>}</For></Select></label>
    <div role="group" aria-label="Okres" class="analytics-toggle"><For each={[1,3,7] as const}>{n=><Toggle type="button" aria-pressed={s.period()===n} onClick={()=>setPeriod(n)}>{n} d</Toggle>}</For></div>
   </div>
   <div class="analytics-playback" role="group" aria-label="Sterowanie symulacją">
     <Button type="button" onClick={()=>{draft.paused=!s.paused();}}>{s.paused()?"Wznów":"Wstrzymaj"}</Button>
     <Button type="button" onClick={()=>{draft.paused=true;advance();}}>+15 min</Button>
     <Button type="button" onClick={()=>{draft.paused=true;replay.restart();refresh();}}>Od początku</Button>
   </div>
  </div>
  <div class="analytics-updated">
    <strong classList={{playing:!s.paused()}}>{s.paused()?"Pauza":"Symulacja"}</strong>
    <span>{clock.format(s.data().updatedAt)}</span>
    <span>1 s = 15 min · bez połączenia z giełdą</span>
  </div>
   <div class="analytics-metrics">
    <Metric label="Ostatnia cena" value={num(selected()?.price,priceFormat)} detail={s.symbol()}/>
    <Metric label="Zmiana 24 h" value={pct(selected()?.changePct)} detail="Sesja symulowana" tone={pnlTone(selected()?.changePct)}/>
    <Metric label="Zakres 24 h" value={selected()?num(selected()?.rangePct)+"%":"—"} detail="Od minimum do maksimum"/>
    <Metric label="Obrót 24 h" value={num(selected()?.quoteVolume,compact)} detail="W walucie kwotowania"/>
   </div>
   <article class="analytics-card analytics-breadth">
     <header><div><h2>Szerokość rynku</h2><p>{market().length} par · zmiana w ciągu 24 h</p></div>
       <span>Średnio <b class={pnlTone(s.data().breadth.mean)}>{pct(s.data().breadth.mean)}</b></span>
     </header>
     <div class="breadth-bar" aria-hidden="true">
       <span style={{flex:s.data().breadth.up}}/><span style={{flex:s.data().breadth.flat}}/><span style={{flex:s.data().breadth.down}}/>
     </div>
     <div class="breadth-scale"><span class="gain">Rosną {s.data().breadth.up}</span>
       <span>Bez zmian {s.data().breadth.flat}</span><span class="loss">Spadają {s.data().breadth.down}</span></div>
   </article>
   <article class="analytics-card">
    <header><div><h2>{s.symbol()} · historia ceny</h2><p>Świece 15 min · {s.period()} d · wykres bazowy pokazuje początek symulacji</p></div><ActionLink href={props.instrumentHref(s.symbol())} onClick={e=>props.open(e,s.symbol())}>Wykres bazowy</ActionLink></header>
    <PriceTrend label={"Historia ceny "+s.symbol()} points={history()} theme={props.theme} revision={revision()}/>

   </article>
   <article class="analytics-card">
    <header><div><h2>Skaner rynku</h2><p>{s.queryText().trim()?"Wyniki wyszukiwania · obie strony rynku":"Do 12 par · ostatnie 24 h"}</p></div><label>Szukaj pary <SearchField type="search" placeholder="np. ETH" value={s.queryText()} onInput={e=>{draft.queryText=e.currentTarget.value;}}/></label></header>
    <div role="group" aria-label="Kolejność rankingu" class="analytics-toggle analytics-rank"><For each={Object.keys(rankLabels) as Rank[]}>{rank=><Toggle type="button" aria-pressed={s.rank()===rank} onClick={()=>{draft.rank=rank;}}>{(s.queryText().trim()?searchLabels:rankLabels)[rank]}</Toggle>}</For></div>
    <div class="analytics-table-scroll"><table><thead><tr><th scope="col">Para</th><th scope="col">Cena</th><th scope="col">Zmiana 24 h</th><th scope="col">Zakres</th></tr></thead><tbody>
     <Index each={rows()} fallback={<tr><td colspan="4">{s.queryText()?"Nie znaleziono pasujących notowań.":"Brak notowań w tej kategorii."}</td></tr>}>
       {row=><tr classList={{chosen:row().symbol===s.symbol()}}>
         <th scope="row"><Button class="analytics-symbol" type="button"
           onFocus={()=>{draft.paused=true;}} onClick={()=>{draft.paused=true;setSymbol(row().symbol);}}>{row().symbol}</Button></th>
         <td>{num(row().price,priceFormat)}</td><td class={pnlTone(row().changePct)}>{pct(row().changePct)}</td><td>{num(row().rangePct)}%</td>
       </tr>}
     </Index>
    </tbody></table></div>
    <p class="analytics-note">Wybór pary zatrzymuje symulację, żeby zachować kolejność rankingu.</p>
   </article>
 </>;
}

function MarketReplayContext(props: { model: AnalyticsWorkspace }) {
 const {s,selected,market,pnlTone}=props.model;
 return <SummaryWidget class="analytics-context" title="Sesja 24 h" subtitle={s.symbol()} fields={[
  {label:"Maksimum",value:num(selected()?.high,priceFormat)},
  {label:"Minimum",value:num(selected()?.low,priceFormat)},
  {label:"Zmiana 1 h",value:pct(s.data().momentum),tone:pnlTone(s.data().momentum)},
  {label:"Próba notowań",value:market().length ? num(market().length)+" par" : "—"},
 ]} note={(selected()?"Znacznik notowania: "+clock.format(selected()!.time)+".":"Oczekuję na notowanie wybranej pary.")+" Źródło: dane syntetyczne."}/>;
}


export function AnalyticsWidgets(props: {model:AnalyticsWorkspace;theme:string;instrumentHref:(symbol:string)=>string;
 open:(e:MouseEvent,symbol:string)=>void;account:PaperWorkspaceAccount;ordersHref:string;openOrders:(e:MouseEvent)=>void}) {
 return <div class="analytics-page" data-time={props.model.s.data().updatedAt}>
  <AnalyticsTabs view={props.model.s.tab()} select={view=>{props.model.draft.tab=view;}}
    market={<MarketReplayWidgets {...props}/>}
    account={<PaperAnalytics account={props.account} ordersHref={props.ordersHref} openOrders={props.openOrders}/>}/>
 </div>;
}

export function AnalyticsContext(props: {model:AnalyticsWorkspace;account:PaperWorkspaceAccount}) {
 return <Show when={props.model.s.tab()==="market"} fallback={<PaperAnalyticsContext account={props.account}/>}>
  <MarketReplayContext model={props.model}/>
 </Show>;
}
