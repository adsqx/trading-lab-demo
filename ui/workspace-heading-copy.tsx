import { ActionLink, IconButton } from "./controls";
import { formatContract } from "./market-catalog";
import { workspacePaths } from "./market-route";
import type { WorkspaceRouter } from "./routing/router";
import type { WorkspaceHeadingData } from "./WorkspacePageHeader";
import type { WorkspaceModel } from "./workspace/model";

export function workspaceHeadingFor(model: WorkspaceModel, router: WorkspaceRouter): WorkspaceHeadingData {
  const { s, selected, sheet, symbol } = model;
  function marketLink(label: string, className: string) {
    return <ActionLink class={className} href={router.href(workspacePaths.markets)}
      onClick={event => router.open(event, workspacePaths.markets)}>{label}</ActionLink>;
  }
  switch (s.route.kind()) {
    case "home":
      return {
        id:"trading-home-title", title:"Przegląd rynku", class:"public-hero",
        eyebrow:"OBSERWACJA RYNKU · TYLKO ODCZYT",
        description:"Puls rynku jest symulacją. Poniżej możesz przełączyć notowania wybranego instrumentu na Binance Spot.",
        get action() { return marketLink("Przeglądaj rynki","public-action"); },
      };
    case "instrument":
      return {
        get id() { return sheet() ? "market-sheet-title" : "instrument-page-title"; },
        get title() { return symbol(); },
        get eyebrow() { return s.dataSource() === "spot" ? "BINANCE SPOT" : "SYMULACJA RYNKU"; },
        get description() {
          return s.dataSource() === "spot" ? "Rynek kasowy · tylko odczyt" :
            (selected() ? formatContract(selected()!.contractType) : "Instrument") + " · tylko odczyt";
        },
        get action() {
          return sheet() ? <IconButton type="button" class="market-sheet-close"
            aria-label="Zamknij panel instrumentu" onClick={router.close}>×</IconButton> :
            marketLink("Wszystkie rynki","instrument-back-link");
        },
      };
    case "markets":
      return {
        id:"market-directory-title", title:"Rynki Krypto",
        description:"Katalog i ceny na liście pochodzą z symulacji. Wybrane pary można otworzyć w trybie Binance Spot.",
      };
    case "analytics":
      return {
        id:"analytics-title", title:"Analityka",
        description:"Przeanalizuj symulowany rynek lub historię swojego portfela testowego.",
      };
    case "chat":
      return {
        id:"workspace-route-title", title:"Czat",
        description:"Lokalna symulacja bez AI. Odpowiedzi pochodzą z krótkiego słownika.",
      };
    case "orders":
      return {
        id:"workspace-route-title", title:"Zlecenia",
        description:"Portfel wirtualny do ćwiczeń. Bez składania zleceń na giełdzie.",
      };
  }
}
