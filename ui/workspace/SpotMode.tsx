import { Show } from "solid-js";
import { SegmentedControl } from "../SegmentedControl";
import type { WorkspaceModel } from "./model";
import type { SpotSnapshot } from "../live-market-feed";
import "./spot-mode.css";

export const spotPriceStatus = (snapshot: SpotSnapshot) => ({
  connecting: "Łączenie…", live: "Na żywo · WebSocket", rest: "Odczyt okresowy · REST",
  stale: "Ostatni odczyt · nie na żywo", unavailable: "Źródło niedostępne",
}[snapshot.status]);

export function SpotMode(props: { model: WorkspaceModel }) {
  const { s, spot, spotSupported, selectSource } = props.model;
  return (
    <div class="spot-mode" data-data-source={s.dataSource()}>
      <SegmentedControl variant="chart-toolbar" label="Źródło danych instrumentu" options={[
        { value: "demo", label: "Symulacja" }, { value: "spot", label: "Binance Spot" },
      ] as const} value={s.dataSource()} onChange={selectSource} />
      <Show when={s.dataSource() === "spot"}>
        <p class="spot-mode-note" role="status">
          Binance Spot · tylko odczyt · {spotSupported() ? spotPriceStatus(spot()) : "instrument poza zakresem Spot"}.
        </p>
        <Show when={!spotSupported()}>
          <p class="spot-mode-note">Dostępne na żywo: BTC/USDT, ETH/USDT i SOL/USDT. Symulację włączysz powyżej.</p>
        </Show>
      </Show>
    </div>
  );
}
