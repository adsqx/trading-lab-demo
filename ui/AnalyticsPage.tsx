import { bySymbol, lastQuery, rankMarket, trendPoints, type Rank } from "./market-queries";
import { ActionLink, Button, SearchField, Select, Toggle } from "./controls";
import { For, Show, onCleanup, onMount, type JSX } from "solid-js";
import { createSolidStore } from "@adsq/solid-signal-store";
import { analytics, type AnalyticsData, type AnalyticsDays, type AnalyticsPoint } from "./analytics-source";
import { PanelCard } from "./PanelCard";
import "./analytics-page.css";

const format=new Intl.NumberFormat("pl-PL",{maximumFractionDigits:2});
const priceFormat=new Intl.NumberFormat("pl-PL",{maximumFractionDigits:10});
const compact=new Intl.NumberFormat("pl-PL",{notation:"compact",maximumFractionDigits:1});
const clock=new Intl.DateTimeFormat("pl-PL",{dateStyle:"short",timeStyle:"short"});
const tick=new Intl.DateTimeFormat("pl-PL",{hour:"2-digit",minute:"2-digit"});
const dailyTick=new Intl.DateTimeFormat("pl-PL",{month:"numeric",day:"numeric"});
const num=(v:number|null|undefined,fmt=format)=>typeof v==="number"&&Number.isFinite(v)?fmt.format(v):"—";
const pct=(v:number|undefined)=>typeof v==="number"&&Number.isFinite(v)?(v>0?"+":"")+num(v)+"%":"—";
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

export function AnalyticsPage(props:{symbols:readonly string[];theme:string;focused?:boolean;sidebar:JSX.Element;instrumentHref:(symbol:string)=>string;open:(e:MouseEvent,symbol:string)=>void}) {
 const state=createSolidStore<{data:AnalyticsData|null;period:AnalyticsDays;symbol:string;queryText:string;rank:Rank;busy:boolean;failure:string}>(
  {data:null,period:1,symbol:"BTCUSDT",queryText:"",rank:"gainers",busy:true,failure:""},"trading-analytics");
 const s=state.store;
 const draft=s.$draft;
 const options=()=>props.symbols;
 function refresh(symbol=s.symbol(),days=s.period()){
   draft.data=analytics(symbol,days);
   draft.busy=false;
 }
 onMount(()=>{
   if(props.focused)document.getElementById("analytics-title")?.focus({preventScroll:true});
   refresh();
   onCleanup(()=>state.destroy());
 });
 const result=()=>{const d=s.data();return d?.symbol===s.symbol()&&d.days===s.period()?d:null;};
 const market=()=>result()?.market??[];
 const select=lastQuery((data:AnalyticsData|null)=>data?bySymbol(data.market,data.symbol):undefined);
 const selected=()=>select(result());
 const history=()=>result()?.history??[];
 const revision=()=>s.symbol()+":"+s.period()+":"+(result()?.updatedAt??"loading");
 const rows=()=>rankMarket(market(),s.rank(),s.queryText());
 function setPeriod(days:AnalyticsDays){if(s.period()!==days){draft.period=days;void refresh(s.symbol(),days);}}
 function setSymbol(symbol:string){if(options().includes(symbol)&&s.symbol()!==symbol){draft.symbol=symbol;void refresh(symbol,s.period());}}
 const pnlTone=(x:number|null|undefined)=>x==null?"":x>0?"gain":x<0?"loss":"";
 return <>
  {props.sidebar}
  <main class="content analytics-page workspace-route-flow" aria-labelledby="analytics-title" aria-busy={s.busy()}>
  <div class="analytics-controls">
   <div class="analytics-actions">
    <label>Instrument <Select value={s.symbol()} onChange={e=>setSymbol(e.currentTarget.value)}><For each={options()}>{symbol=><option value={symbol}>{symbol}</option>}</For></Select></label>
    <div role="group" aria-label="Okres" class="analytics-toggle"><For each={[1,3,7] as const}>{n=><Toggle type="button" aria-pressed={s.period()===n} onClick={()=>setPeriod(n)}>{n} d</Toggle>}</For></div>
   </div>
  </div>
  <div class="analytics-updated" role="status">{s.busy()?"Pobieram dane…":s.failure()|| (result()?  "Czas symulacji: "+clock.format(result()!.updatedAt):"Brak odczytu.")}</div>
   <div class="analytics-metrics">
    <Metric label="Ostatnia cena" value={num(selected()?.price,priceFormat)} detail={s.symbol()}/>
    <Metric label="Zmiana 24 h" value={pct(selected()?.changePct)} detail="Sesja symulowana" tone={pnlTone(selected()?.changePct)}/>
    <Metric label="Zakres 24 h" value={selected()?num(selected()?.rangePct)+"%":"—"} detail="Różnica maksimum i minimum względem minimum"/>
    <Metric label="Obrót 24 h" value={num(selected()?.quoteVolume,compact)} detail="W walucie kwotowania"/>
   </div>
   <article class="analytics-card">
    <header><div><h2>{s.symbol()} · historia ceny</h2><p>Zamknięte świece · {s.period()} d</p></div><ActionLink href={props.instrumentHref(s.symbol())} onClick={e=>props.open(e,s.symbol())}>Otwórz wykres</ActionLink></header>
    <PriceTrend label={"Historia ceny "+s.symbol()} points={history()} theme={props.theme} revision={revision()}/>
    <Show when={result()?.errors.history}><p class="analytics-note">{result()?.errors.history}</p></Show>
   </article>
   <article class="analytics-card">
    <header><div><h2>Skaner rynku</h2><p>Ranking notowań z ostatnich 24 h.</p></div><label>Szukaj pary <SearchField type="search" placeholder="np. ETH" value={s.queryText()} onInput={e=>{draft.queryText=e.currentTarget.value;}}/></label></header>
    <div role="group" aria-label="Kolejność rankingu" class="analytics-toggle analytics-rank"><For each={Object.keys(rankLabels) as Rank[]}>{rank=><Toggle type="button" aria-pressed={s.rank()===rank} onClick={()=>{draft.rank=rank;}}>{rankLabels[rank]}</Toggle>}</For></div>
    <div class="analytics-table-scroll"><table><thead><tr><th scope="col">Para</th><th scope="col">Cena</th><th scope="col">Zmiana 24 h</th><th scope="col">Zakres</th></tr></thead><tbody>
     <For each={rows()} fallback={<tr><td colspan="4">{s.busy()?"Pobieram notowania…":s.queryText()?"Nie znaleziono pasujących notowań.":"Brak notowań w tej kategorii."}</td></tr>}>{row=><tr><th scope="row"><Button class="analytics-symbol" type="button" onClick={()=>setSymbol(row.symbol)}>{row.symbol}</Button></th><td>{num(row.price,priceFormat)}</td><td class={pnlTone(row.changePct)}>{pct(row.changePct)}</td><td>{num(row.rangePct)}%</td></tr>}</For>
    </tbody></table></div>
    <Show when={result()?.errors.market}><p class="analytics-note">{result()?.errors.market}</p></Show>
   </article>
 </main>
 <aside class="right analytics-context workspace-route-flow" data-workspace-secondary aria-label="Kontekst analityki">
  <PanelCard class="summary analytics-context-card">
   <div class="card-head"><b>Sesja 24 h</b><span>{s.symbol()}</span></div>
   <dl><div><dt>Maksimum</dt><dd>{num(selected()?.high,priceFormat)}</dd></div>
   <div><dt>Minimum</dt><dd>{num(selected()?.low,priceFormat)}</dd></div>
   <div><dt>Próba notowań</dt><dd>{market().length ? num(market().length)+" par" : "—"}</dd></div></dl>
   <p class="summary-note">{selected()?"Znacznik notowania: "+clock.format(selected()!.time)+".":"Oczekuję na notowanie wybranej pary."} Źródło: dane syntetyczne.</p>
  </PanelCard>
 </aside>
 </>;
}
