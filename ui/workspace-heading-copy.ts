import type { MarketRoute } from "./market-route";
import type { WorkspaceHeadingData } from "./WorkspacePageHeader";

const marketDescription = 'Wybierz instrument z katalogu. Wykresy i ceny pochodzą z lokalnej symulacji, nie z giełdy.';

export function workspaceHeadingFor(route:MarketRoute["kind"], expanded:boolean):WorkspaceHeadingData|undefined {
 const common={expanded,referenceDescription:marketDescription};
 switch(route){
  case "markets":return {...common,id:"market-directory-title",title:"Rynki Krypto",description:marketDescription};
  case "analytics":return {...common,id:"analytics-title",title:"Analityka",description:"Zmiany cen i zakresy w symulowanej sesji."};
 case "chat":return {...common,id:"workspace-route-title",title:"Czat",description:"Lokalna symulacja bez AI. Odpowiedzi pochodzą z krótkiego słownika."};
  case "orders":return {...common,id:"workspace-route-title",title:"Zlecenia",description:"Symulator pokazuje fikcyjny rynek. Zlecenia nie są obsługiwane."};
  default:return undefined;
 }
}
