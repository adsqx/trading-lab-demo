import { validSymbol } from "./market-catalog";

export const workspacePaths = {home:"/",markets:"/rynki",chat:"/czat",orders:"/zlecenia",analytics:"/analityka"} as const;
type WorkspacePage = keyof typeof workspacePaths;
export type MarketRoute = {kind:WorkspacePage} | {kind:"instrument";symbol:string};
export function marketPath(symbol:string){return "/rynki/"+encodeURIComponent(symbol);}
export function readMarketRoute(path:string):MarketRoute|null{
  for(const kind of Object.keys(workspacePaths) as WorkspacePage[]){
    const url=workspacePaths[kind];
    if(path===url||(url!=="/"&&path===url+"/"))return {kind};
  }
  const match=/^\/rynki\/([^/]+)\/?$/.exec(path);
  if(!match||match[1]!.length>480)return null;
  try {
    const symbol=decodeURIComponent(match[1]!).toUpperCase();
    return validSymbol(symbol)?{kind:"instrument",symbol}:null;
  }catch{return null;}
}

export function routeTitle(route:MarketRoute):string {
  if(route.kind==="instrument")return route.symbol+" · Trading Lab Demo";
  const titles={home:"Trading Lab · Symulacja rynku",markets:"Rynki · Trading Lab Demo",chat:"Czat · Trading Lab Demo",orders:"Zlecenia · Trading Lab Demo",analytics:"Analityka · Trading Lab Demo"} as const;
  return titles[route.kind];
}
