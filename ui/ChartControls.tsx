import { Show } from "solid-js";
import { SegmentedControl, type Segment } from "./SegmentedControl";
import { WorkerChart } from "./WorkerChart";
import type { ChartInterval } from "./market-stream";
import "./chart-terminal.css";

const intervalOptions: readonly Segment<ChartInterval>[] = [
  {value:"1s",label:"1s"}, {value:"30s",label:"30s"}, {value:"1m",label:"1m"},
  {value:"5m",label:"5m"}, {value:"15m",label:"15m"},
];

/** All home and instrument charts share one lifecycle, with a fresh renderer per feed. */
export function MarketChart(props:{
  symbol:string; interval:ChartInterval; onInterval:(value:ChartInterval)=>void;
  tall?:boolean; theme:string;
}) {
  return <section class="terminal-chart" aria-label={"Notowania "+props.symbol}>
    <SegmentedControl variant="chart-toolbar" label="Interwał wykresu" options={intervalOptions}
      value={props.interval} onChange={props.onInterval}/>
    <Show keyed when={props.symbol+"|"+props.interval}>{key=>{
      const [symbol,interval]=key.split("|");
      return <WorkerChart series={{symbol,interval:interval as ChartInterval}}
        tall={props.tall} theme={props.theme}/>;
    }}</Show>
  </section>;
}
