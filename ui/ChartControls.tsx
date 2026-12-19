import { Show } from "solid-js";
import { SegmentedControl, type Segment } from "./SegmentedControl";
import { WorkerChart } from "./WorkerChart";
import type { ChartInterval } from "./market-stream";
import type { Candle } from "./model";
import "./chart-terminal.css";

const intervalOptions: readonly Segment<ChartInterval>[] = [
  {value:"1s",label:"1s"}, {value:"30s",label:"30s"}, {value:"1m",label:"1m"},
  {value:"5m",label:"5m"}, {value:"15m",label:"15m"},
];

/** All home and instrument charts share one lifecycle, with a fresh renderer per feed. */
export function MarketChart(props:{
  symbol:string; interval:ChartInterval; onInterval:(value:ChartInterval)=>void;
  tall?:boolean; theme:string; source?:"spot"; rows?:readonly Candle[];
}) {
  return <section class="terminal-chart" aria-label={"Notowania "+props.symbol}>
    <SegmentedControl variant="chart-toolbar" label="Interwał wykresu" options={props.source === "spot" ? intervalOptions.filter(x => x.value !== "30s") : intervalOptions}
      value={props.interval} onChange={props.onInterval}/>
    <Show keyed when={props.symbol+"|"+props.interval+"|"+(props.source ?? "demo")}>{key=>{
      const [symbol,interval,source]=key.split("|");
      return <WorkerChart series={{symbol,interval:interval as ChartInterval,source:source === "spot" ? "spot" : undefined}}
        rows={props.rows} tall={props.tall} theme={props.theme}/>;
    }}</Show>
  </section>;
}
