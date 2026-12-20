import { Show } from "solid-js";
import { AnalyticsAccountEmpty, AnalyticsFills, AnalyticsMetric, AnalyticsSourceBadge,
  analyticsMoney, analyticsTone, type AnalyticsFill } from "../analytics-view";
import { lastQuery } from "../market-queries";
import { SummaryWidget } from "../SummaryWidget";
import type { PaperPortfolio } from "./client";
import type { PaperWorkspaceAccount } from "./workspace-account";

export function summarizePaperPortfolio(portfolio: PaperPortfolio) {
  let open = 0, realized = 0;
  for (const position of portfolio.positions) {
    if (Number(position.quantity) > 0) open++;
    realized += Number(position.realizedPnl);
  }
  return {open, realized, fills:portfolio.fills.length};
}

function mapFill(fill: PaperPortfolio["fills"][number]): AnalyticsFill {
  return {id:fill.id,at:fill.at,symbol:fill.symbol,side:fill.side==="buy"?"BUY":"SELL",
    price:Number(fill.price),quantity:Number(fill.quantity),annotation:analyticsMoney(Number(fill.notional),"USDT")};
}

export function PaperAnalytics(props:{account:PaperWorkspaceAccount;ordersHref:string;openOrders:(e:MouseEvent)=>void}) {
  const {s}=props.account;
  const portfolio=()=>s.readiness()==="ready"?s.portfolio():null;
  const summarize=lastQuery(summarizePaperPortfolio);
  const summary=()=>{const snapshot=portfolio();return snapshot?summarize(snapshot):null;};
  const recent=lastQuery((fills:PaperPortfolio["fills"])=>fills.map(mapFill).sort((a,b)=>b.at-a.at));
  const rows=()=>{const snapshot=portfolio();return snapshot?recent(snapshot.fills):[];};
  return <>
    <AnalyticsSourceBadge source="Symulator Trading Lab" detail="Portfel testowy · bez zleceń na giełdzie"
      state={s.readiness()==="loading"?"Sprawdzam połączenie…":s.readiness()==="unavailable"?"Brak aktywnego portfela.":s.stream()==="connected"?"Odbieram aktualizacje": "Ostatni odczyt portfela"}/>
    <Show when={portfolio()} fallback={<Show when={s.readiness()!=="loading"}>
      <AnalyticsAccountEmpty title="Brak aktywnego portfela testowego"
        description="Jeśli ta instalacja ma podłączony symulator, otwórz Zlecenia, by połączyć portfel. W podglądzie bez serwera nie ma historii transakcji."
        ordersHref={props.ordersHref} openOrders={props.openOrders}/>
    </Show>}>{current=><>
      <div class="analytics-metrics">
        <AnalyticsMetric label="Dostępna gotówka" value={analyticsMoney(Number(current().cash),current().currency)} detail="Wirtualne środki"/>
        <AnalyticsMetric label="Zrealizowany wynik" value={analyticsMoney(summary()?.realized,current().currency)} tone={analyticsTone(summary()?.realized)} detail="Z rejestru portfela testowego"/>
        <AnalyticsMetric label="Otwarte pozycje" value={String(summary()?.open??0)} detail="Instrumenty z ilością większą od zera"/>
        <AnalyticsMetric label="Wykonania w próbce" value={String(summary()?.fills??0)} detail="Widoczna historia testowych transakcji"/>
      </div>
      <AnalyticsFills rows={rows()} description="Historia tego portfela testowego. Do 200 najnowszych wykonań."
        lastColumn="Wartość" empty="Portfel nie ma zapisanych wykonań."/>
    </>}</Show>
  </>;
}

export function PaperAnalyticsContext(props:{account:PaperWorkspaceAccount}) {
 const {s}=props.account;
 return <SummaryWidget title="Portfel testowy" subtitle="Symulator" fields={[
  {label:"Środki testowe",value:props.account.summary.balance??"—"},
  {label:"Stan historii",value:s.readiness()==="ready"?"Połączona":"Niedostępna"},
 ]} note="Tylko dane portfela testowego w tej sesji. Bez zleceń na Binance."/>;
}
