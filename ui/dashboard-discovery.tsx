import { CardRail, type Insight } from "./dashboard-insights";
import { marketPath } from "./market-route";

const historyKey="trading-lab-recent-instruments";
const maxHistory=8;
function rawHistory():string[] {
  try {
    const raw:unknown=JSON.parse(localStorage.getItem(historyKey)??"[]");
    return Array.isArray(raw)?raw.filter((value):value is string=>typeof value==="string"&&value.length<=36).slice(0,maxHistory):[];
  } catch{return [];}
}
/** Only explicit instrument route visits, in this browser; no account or order data. */
export function rememberInstrumentView(symbol:string) {
  try {
    const previous=rawHistory();
    if(previous[0]===symbol)return;
    localStorage.setItem(historyKey,JSON.stringify([symbol,...previous.filter(value=>value!==symbol)].slice(0,maxHistory)));
  } catch{/* Storage may be disabled. Discovery still works. */}
}

export function discoveryCards(symbols:readonly string[]) {
  const known=new Set(symbols), recent=[...new Set(rawHistory())].filter(symbol=>known.has(symbol)).slice(0,4);
  const examples=["BTCUSDT","ETHUSDT","SOLUSDT","BNBUSDT"].filter(symbol=>known.has(symbol));
  const choices=recent.length?recent:examples.length?examples:symbols.slice(0,4);
  const motifs=["grid","wave","rings","orbit"] as const;
  const cards:Insight[]=choices.map((symbol,i)=>({
    label:recent.length?"Ostatnio oglądane":"Do odkrycia",value:()=>symbol,
    detail:()=>recent.length?"Wróć do wykresu instrumentu":"Zobacz wykres i szczegóły rynku",
    href:marketPath(symbol),motif:motifs[i%4]!,size:i===0?"wide":"narrow",
  }));
  return {recent:recent.length>0,cards};
}

const editorialDate="2026-12-19";
const editorialNews:readonly Insight[]=[
  {label:"Binance · Rynek krypto",value:()=>"Komunikat o transakcjach z wybranymi dostawcami usług krypto",
   detail:()=>"Otwórz komunikat Binance",time:{date:"2026-12-18",label:"18 gru 2026"},
   href:"https://www.binance.com/en/support/announcement/detail/bc7d0069ec434881806e3bdd7582063c",external:true,motif:"wave",size:"wide"},
  {label:"EBC · Polityka pieniężna",value:()=>"EBC podniósł trzy główne stopy o 25 pkt bazowych",
   detail:()=>"Otwórz komunikat EBC",time:{date:"2026-12-17T14:15:00+01:00",label:"17 gru 2026 · 14:15 CET"},
   href:"https://www.ecb.europa.eu/press/pr/date/2026/html/ecb.mp261217~97b834c192.en.html",external:true,motif:"grid",size:"wide"},
  {label:"Eurostat · Dane gospodarcze",value:()=>"Inflacja w strefie euro spadła do 3,7% w listopadzie",
   detail:()=>"Otwórz publikację Eurostatu",time:{date:"2026-12-17",label:"17 gru 2026"},
   href:"https://ec.europa.eu/eurostat/web/products-euro-indicators/w/2-17122026-ap",external:true,motif:"rings",size:"wide"},
  {label:"Fed · Polityka pieniężna",value:()=>"Federal Reserve podniósł stopy o 25 pkt bazowych",
   detail:()=>"Otwórz komunikat Fed",time:{date:"2026-12-09T14:00:00-05:00",label:"9 gru 2026 · 14:00 EST"},
   href:"https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm",external:true,motif:"orbit",size:"wide"},
];

export function DashboardDiscovery(props:{symbols:readonly string[];href:(path:string)=>string;open:(event:MouseEvent,path:string)=>void}) {
  const selections=()=>discoveryCards(props.symbols);
  return <div class="dashboard-discovery">
    <CardRail id="recommended" title="Polecane dla Ciebie" variant="discover" cards={selections().cards}
      subtitle={selections().recent?"Ostatnio oglądane w tej przeglądarce":"Do odkrycia · przykładowe rynki, nie rekomendacje inwestycyjne"}
      href={props.href} open={props.open}/>
    <CardRail id="news" title="Najnowsze informacje" variant="news" cards={editorialNews}
      subtitle={"Wybór redakcyjny • stan na "+editorialDate.split("-").reverse().join(".")+" • bez aktualizacji na żywo"}
      href={props.href} open={props.open}/>
  </div>;
}
