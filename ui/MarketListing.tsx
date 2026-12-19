import { Show } from "solid-js";
import { Select, SearchField } from "./controls";
import { formatContract, type Instrument } from "./market-catalog";
import type { DirectoryOrder } from "./market-queries";
import type { Quote } from "./simulator";
import { tone } from "./model";
import { sparkPath } from "./sparkline";
import { dailyMove, directoryPrice } from "./directory-values";
import "./market-directory.css";

type DirectoryProps = {
  id:string;
  query:string;
  total:number;
  count:number;
  status?:string;
  order:DirectoryOrder;
  onSort:(value:DirectoryOrder)=>void;
  onQuery:(value:string)=>void;
};

export function MarketTools(props:DirectoryProps) {
  return <>
    <header class="market-directory-head">
      <div class="directory-count">
        <strong>Instrumenty</strong>
        <small aria-live="polite">{props.query.trim()?props.count+" / ":""}{props.total}</small>
      </div>
      <Select class="directory-order" aria-label="Kolejność instrumentów" value={props.order}
        onChange={event=>props.onSort(event.currentTarget.value as DirectoryOrder)}>
        <option value="default">Domyślnie</option>
        <option value="symbol">Nazwa A–Z</option>
        <option value="gainers">Zmiana ↓</option>
        <option value="losers">Zmiana ↑</option>
        <option value="volume">Obrót ↓</option>
      </Select>
      <label class="directory-filter" for={props.id}>
        <span class="sr-only">Szukaj instrumentu w symulatorze</span>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
          <circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 5 5"/>
        </svg>
        <SearchField id={props.id} class="market-filter" placeholder="Szukaj pary, np. ETH lub USDC"
          value={props.query} autocomplete="off" maxLength={70} onInput={e=>props.onQuery(e.currentTarget.value)}/>
      </label>
    </header>
    <Show when={props.status}><p class="quote-status" role="status">{props.status}</p></Show>
    <div class="market-titles">
      <span>Instrument</span><span class="directory-kind">Kontrakt</span>
      <span class="directory-trace" title="24 syntetyczne próbki godzinne">Przebieg</span>
      <span><span class="directory-wide">Ostatnia </span>cena</span>
      <span>Zmiana 24 h</span>
    </div>
  </>;
}

/** Hourly samples; the percentage uses the full simulated day. */
export function MarketTrace(props:{samples?:readonly number[]}) {
  const path=()=>sparkPath(props.samples??[]);
  return <Show when={path()} fallback={<span class="directory-no-trace" aria-hidden="true">—</span>}>
    {d=><svg viewBox="0 0 84 28" aria-hidden="true"><path d={d()} fill="none" stroke="currentColor"
      stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>}
  </Show>;
}

export function MarketListing(props:{item:Instrument;quote?:Quote;samples?:readonly number[]}) {
  const item=()=>props.item;
  const kind=()=>formatContract(item().contractType);
  const mark=()=>Array.from(item().baseAsset.replace(/^10{2,}(?=\p{L})/u,"")).slice(0,2).join("");
  const price=()=>directoryPrice(props.quote?.price);
  const change=()=>dailyMove(props.quote?.change);
  return <>
    <span class="directory-name">
      <span class="directory-mark" aria-hidden="true">{mark()}</span>
      <span class="market-pair" title={item().symbol}>
        <strong>{item().baseAsset}<span class="directory-unit"> / {item().quoteAsset}</span></strong>
        <small>{item().symbol}</small>
      </span>
    </span>
    <span class="directory-kind">{kind()}</span>
    <span class="directory-trace" aria-hidden="true"><MarketTrace samples={props.samples}/></span>
    <span class="market-quote" title={price()+" "+item().quoteAsset}>{price()}</span>
    <span class={"market-change "+tone(props.quote?.change)} title={change()}>{change()}</span>
  </>;
}
