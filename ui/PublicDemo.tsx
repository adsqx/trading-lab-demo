import { ActionLink, IconButton } from "./controls";
import { createWorkspaceRail, WorkspaceRailHead, RailSymbol, RailMore } from "./workspace-rail";
import { AnalyticsPage } from "./AnalyticsPage";
import { isEdgeLayout, layoutForViewport, useLayoutVariant, type LayoutVariant } from "./layout-variant";
import { DesktopLayoutPicker, LayoutWidthButton, MobileLayoutPicker } from "./LayoutVariantButton";
import { HomeHero } from "./HomeHero";
import { workspaceHeadingFor } from "./workspace-heading-copy";
import { WorkspacePageHeader } from "./WorkspacePageHeader";
import { NavIcon } from "./NavIcon";
import { InstrumentLookup } from "./InstrumentLookup";
import { Wordmark } from "./Wordmark";
import { For, Show, lazy, onCleanup, onMount } from "solid-js";
import { createSolidStore } from "@adsq/solid-signal-store";
import { AppShell } from "./AppShell";
import { MobileTopBarTransform } from "./MobileTopBarTransform";
import { createHeaderMotion } from "./mobile-header-motion";
import { MarketChart } from "./ChartControls";
import { catalog, marketSnapshot, quotes, traces } from "./simulator";
import { bySymbol, catalogQuery, lastQuery, selectRows } from "./market-queries";
import { formatContract } from "./market-catalog";
import { marketPath, readMarketRoute, workspacePaths, type MarketRoute } from "./market-route";
import { format as f, tone } from "./model";
import type { ChartInterval } from "./market-stream";
import { MarketPulse } from "./MarketPulse";
import { MarketTools, MarketMore, MarketListing } from "./MarketListing";

const DemoChat=lazy(()=>import("./DemoChat"));
const components=[{kind:"home",label:"Panel",icon:"◫"},{kind:"markets",label:"Rynki",icon:"☆"},{kind:"chat",label:"Czat",icon:"◌"},{kind:"orders",label:"Zlecenia",icon:"↕"},{kind:"analytics",label:"Analityka",icon:"▥"}] as const;
const titles={home:"Panel rynku",markets:"Rynki",chat:"Czat",orders:"Zlecenia",analytics:"Analityka"} as const;
type State={route:MarketRoute;phone:boolean;compact:boolean;theme:"dark"|"light";symbol:string;interval:ChartInterval;search:string;limit:number};

export function PublicDemo(){
 const variant=useLayoutVariant();
 const leftRail=createWorkspaceRail();
 const layoutMode=()=>layoutForViewport(variant.value(),s.phone());
 const layoutControl=()=> <MobileLayoutPicker value={variant.value()} onSelect={selectLayout}/>;
 const state=createSolidStore<State>({route:{kind:"home"},phone:false,compact:false,theme:"dark",symbol:"BTCUSDT",interval:"5m",search:"",limit:48},"trading-lab-public");
  const s=state.store;
 const d=s.$draft;
 let layout:HTMLDivElement|undefined;
 let mobileHeader:HTMLElement|undefined;
 const motion=createHeaderMotion(compact=>{d.compact=compact;});
 function selectLayout(value:LayoutVariant){
   if(s.phone()&&(isEdgeLayout(value)||isEdgeLayout(variant.value())))motion.snap(false);
   variant.select(value);
 }
 function onPanelScroll(event:Event){
   if(isEdgeLayout(layoutMode()))return;
   if(!s.phone()||sheet())return;
   const top=(event.currentTarget as HTMLElement).scrollTop;
   if(top>=12&&!motion.desired())void motion.animate(true,mobileHeader,layout);
   else if(top<=2&&motion.desired())void motion.animate(false,mobileHeader,layout);
 }
 const listed=new Set(catalog.map(x=>x.symbol));
 const search=catalogQuery(catalog);
 const directory=lastQuery(search.query);
 const findMarket=lastQuery((symbol:string)=>bySymbol(catalog,symbol));
 const selected=()=>findMarket(s.symbol());
 const matches=()=>directory(s.search());
 const popular=selectRows(["BTCUSDT","ETHUSDT","SOLUSDT"],x=>listed.has(x));
 const sheet=()=>s.phone()&&s.route.kind()==="instrument";
 const market=()=>marketSnapshot(s.symbol());
 function updateRoute(){
   const route=readMarketRoute(location.pathname)??{kind:"home" as const};
   if(route.kind==="instrument"&&!listed.has(route.symbol)){
     history.replaceState(null,"",workspacePaths.markets+location.search);
     updateRoute();return;
   }
   d.route=route; d.symbol=route.kind==="instrument"?route.symbol:"BTCUSDT";motion.snap(false);
   layout?.scrollTo({top:0,behavior:"instant"});
   window.scrollTo({top:0,behavior:"instant"});
   document.title=(route.kind==="instrument"?route.symbol:titles[route.kind])+" · Trading Lab – Symulacja";
   const titleId=route.kind==="instrument" ? (sheet()?"market-sheet-title":"instrument-page-title")
     : route.kind==="markets" ? "market-directory-title" : route.kind==="chat"||route.kind==="orders" ? "workspace-route-title" : undefined;
   if(titleId)queueMicrotask(()=>document.getElementById(titleId)?.focus({preventScroll:true}));
 }
 function navigate(path:string){
   if(path===location.pathname)return;
   history.pushState({from:location.pathname},"",path+location.search);updateRoute();
 }
 function open(event:MouseEvent,path:string){
   if(event.button!==0||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
   event.preventDefault();navigate(path);
 }
 function close(){
   if(history.state?.from===workspacePaths.markets){history.back();return;}
   history.replaceState(null,"",workspacePaths.markets+location.search);updateRoute();
 }
 onMount(()=>{
   const media=matchMedia("(max-width:620px)");
   const sync=()=>{d.phone=media.matches;motion.snap(false);};
   sync();media.addEventListener("change",sync);
   updateRoute();window.addEventListener("popstate",updateRoute);
   onCleanup(()=>{motion.clear();state.destroy();window.removeEventListener("popstate",updateRoute);media.removeEventListener("change",sync);});
 });
 const analyticsSidebar=()=> <aside class="sidebar workspace-left-rail public-analytics-sidebar" aria-label="Lewy panel Trading Lab">
   <WorkspaceRailHead width={leftRail.width()} select={leftRail.save}/>
   <nav aria-label="Nawigacja przestrzeni"><For each={components}>{item=><a class="nav" classList={{active:s.route.kind()===item.kind}} href={variant.link(workspacePaths[item.kind])} aria-current={s.route.kind()===item.kind?"page":undefined} aria-label={item.label} title={item.label} onClick={e=>open(e,workspacePaths[item.kind])}><NavIcon name={item.kind}/><span class="workspace-rail-label">{item.label}</span></a>}</For></nav>
   <Show when={leftRail.width()!=="icons"}><div class="workspace-rail-shortcuts"><div class="nav-caption">POPULARNE RYNKI</div><For each={popular}>{symbol=><a title={symbol} aria-label={symbol} href={variant.link(marketPath(symbol))} onClick={e=>open(e,marketPath(symbol))}><RailSymbol symbol={symbol}/></a>}</For><a class="workspace-watch-more" href={variant.link(workspacePaths.markets)} onClick={e=>open(e,workspacePaths.markets)}><RailMore/>Cały katalog w Rynkach</a></div></Show>
 </aside>;
 const navigation=(mobile:boolean)=><nav class={"lab-nav "+(mobile?"phone-nav":"top-quick-nav")} aria-label={mobile?"Nawigacja mobilna":"Nawigacja"}>
   <For each={components}>{item=><a href={variant.link(workspacePaths[item.kind])} aria-current={s.route.kind()===item.kind?"page":undefined} onClick={e=>open(e,workspacePaths[item.kind])}><NavIcon name={item.kind}/>{item.label}</a>}</For>
 </nav>;
 const homeIntro=()=> <WorkspacePageHeader class="account-hero public-hero" id="trading-home-title" eyebrow="SYMULACJA RYNKU · TYLKO ODCZYT"
    title="Przegląd rynku" description="Dane syntetyczne. Ten symulator działa lokalnie i nie jest połączony z giełdą.">
   <ActionLink class="public-action" href={variant.link("/rynki")} onClick={e=>open(e,"/rynki")}>Przeglądaj rynki</ActionLink>
 </WorkspacePageHeader>;
 const instrumentHeader=()=> <WorkspacePageHeader id="instrument-page-title" class="workspace-route-intro" title={s.symbol()} eyebrow="SYMULACJA RYNKU" description={(selected()?formatContract(selected()!.contractType):"Instrument")+" · tylko odczyt"}><ActionLink class="instrument-back-link" href={variant.link("/rynki")} onClick={e=>open(e,"/rynki")}>Wszystkie rynki</ActionLink></WorkspacePageHeader>;
 const desktopInstrumentHeader=()=>variant.expanded()&&!s.phone()&&s.route.kind()==="instrument";

 return <AppShell class="public-demo" workspaceHeading={workspaceHeadingFor(s.route.kind(),variant.expanded())} leftRail={s.route.kind()==="analytics"?leftRail.width():undefined} uiLayout={layoutMode()} fullWidth={variant.fullWidth()} theme={s.theme()} route={s.route.kind()} compactHeader={s.compact()} phone={s.phone()}
   panelRef={el=>{layout=el;}} onScroll={onPanelScroll}

  header={<><header class="topbar public-demo-top"><a class="brand" aria-label="Trading Lab, strona główna" href="/" onClick={e=>open(e,"/")}><Wordmark/></a>
   {navigation(false)}
   <InstrumentLookup catalog={catalog} navigate={navigate} searchAll={value=>{d.search=value;d.limit=48;navigate("/rynki");requestAnimationFrame(()=>document.getElementById("public-market-search")?.focus());}}/>
   <p>DANE SYNTETYCZNE</p><div class="top-actions public-top-actions"><DesktopLayoutPicker value={layoutForViewport(variant.value(),false)} onSelect={selectLayout}/><LayoutWidthButton fullWidth={variant.fullWidth()} onToggle={variant.toggleWidth}/><IconButton type="button" aria-label="Przełącz motyw" onClick={()=>{d.theme=s.theme()==="dark"?"light":"dark";}}><NavIcon name={s.theme()==="dark"?"sun":"moon"}/></IconButton></div></header>
   <MobileTopBarTransform layoutControl={layoutControl()} ref={el=>{mobileHeader=el;}} theme={s.theme()} onTheme={()=>{d.theme=s.theme()==="dark"?"light":"dark";}} onSearch={()=>{navigate("/rynki");requestAnimationFrame(()=>document.getElementById("public-market-search")?.focus());}}/></>}
   navigation={navigation(true)}
   sheet={{active:sheet(),class:"instrument-sheet",labelledBy:"market-sheet-title",height:"near-full",radius:"large",onDismiss:close,
     header:<header class="market-sheet-head"><div class="market-sheet-grip" aria-hidden="true"/><div class="market-sheet-heading"><span class="market-sheet-token" aria-hidden="true">{s.symbol()[0]}</span><div><h1 id="market-sheet-title" tabindex="-1">{s.symbol()}</h1><p>Symulacja · tylko odczyt</p></div></div><IconButton type="button" class="market-sheet-close" aria-label="Zamknij panel instrumentu" onClick={close}>×</IconButton></header>,
     footer:<footer class="market-sheet-trade public-sheet-note">Symulacja · bez składania zleceń</footer>}}>
   <Show when={variant.expanded()&&s.route.kind()==="home"}><HomeHero>{homeIntro()}</HomeHero></Show>
   <Show when={desktopInstrumentHeader()}><HomeHero>{instrumentHeader()}</HomeHero></Show>
   <Show when={s.route.kind()!=="analytics"}><main class="content public-demo-content" classList={{"workspace-route-flow":s.route.kind()==="chat"||s.route.kind()==="orders"||(s.route.kind()==="markets"&&!variant.expanded())}}>
   <Show when={s.route.kind()==="home"}><Show when={!variant.expanded()}>{homeIntro()}</Show><MarketPulse symbols={[...listed]} favorites={["BTCUSDT","ETHUSDT","SOLUSDT"]} sampleFavorites selected={s.symbol()} book={{bid:market().bids?.[0]?.price,ask:market().asks?.[0]?.price,mark:market().markPrice,funding:market().fundingRate}} open={open}/></Show>
   <Show when={s.route.kind()==="markets"}>
    <section class={variant.expanded()?"markets-directory-panel workspace-route-flow":undefined} aria-label="Rynki w symulatorze"><div class="markets-menu markets-full public-market-list">
     <MarketTools id="public-market-search" query={s.search()} count={matches().length} total={catalog.length}
       onQuery={value=>{d.search=value;d.limit=48;}}/>
     <ul class="markets-list" aria-label="Instrumenty w symulatorze"><For each={matches().slice(0,s.limit())}>{item=>
       <li class="public-market-row"><a class="directory-link" href={marketPath(item.symbol)} onClick={e=>open(e,marketPath(item.symbol))}>
         <MarketListing item={item} quote={quotes.get(item.symbol)} samples={traces.get(item.symbol)}/>
       </a></li>
     }</For></ul>
     <Show when={!matches().length}><p role="status" class="markets-note">Nie znaleziono pasujących instrumentów.</p></Show>
     <Show when={matches().length>s.limit()}><MarketMore showMore={()=>{d.limit+=48;}}/></Show>
    </div></section>
   </Show>
   <Show when={s.route.kind()==="instrument"&&!sheet()&&!desktopInstrumentHeader()}>{instrumentHeader()}</Show>
   <Show when={s.route.kind()==="home"||s.route.kind()==="instrument"}>
    <section class="card graph public-demo-graph" aria-label="Wykres rynku">
     <header class="card-head"><b>{s.symbol()}</b><span role="status">Cena: symulacja</span></header>
     <div class="price"><strong>{f(market().lastPrice,10)}</strong><small>{selected()?.quoteAsset}</small><span class={tone(market().priceChangePercent)}>{market().priceChangePercent==null?"—":f(market().priceChangePercent)+"%"}</span><small class="mobile-quote-state" role="status">symulacja</small></div>
     <MarketChart symbol={s.symbol()} interval={s.interval()} onInterval={value=>{d.interval=value;}}
       tall={sheet()} theme={s.theme()}/>
     <div class="market-strip"><span>24H MAX <b>{f(market().highPrice)}</b></span><span>24H MIN <b>{f(market().lowPrice)}</b></span><span>OBRÓT 24H <b>{f(market().quoteVolume,0)}</b></span></div>
    </section>
    <section class="card public-depth"><header class="card-head"><b>Arkusz zleceń</b><span>Top 5 · symulacja</span></header>
     <div class="public-depth-grid"><div><h3>Kupno</h3><For each={market().bids?.slice(0,5)} fallback={<p>Brak danych.</p>}>{level=><div class="book-row bid"><span>{f(level.price,10)}</span><span>{f(level.quantity,6)}</span></div>}</For></div><div><h3>Sprzedaż</h3><For each={market().asks?.slice(0,5)} fallback={<p>Brak danych.</p>}>{level=><div class="book-row ask"><span>{f(level.price,10)}</span><span>{f(level.quantity,6)}</span></div>}</For></div></div>
    </section>
   </Show>
   <Show when={s.route.kind()==="chat"}><DemoChat/></Show>
   <Show when={s.route.kind()==="orders"}><ActionLink class="public-action" href="/rynki" onClick={e=>open(e,"/rynki")}>Przejdź do rynków</ActionLink></Show>
   </main></Show>
 <Show when={s.route.kind()==="analytics"}>
 <AnalyticsPage symbols={catalog.map(x=>x.symbol)} theme={s.theme()} focused sidebar={analyticsSidebar()} instrumentHref={symbol=>variant.link(marketPath(symbol))} open={(event,symbol)=>open(event,marketPath(symbol))}/>
</Show>
 </AppShell>;
}
