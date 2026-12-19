import {workspacePaths} from "../market-route";

import { isPaperSymbol, type PaperSide, type PaperSymbol } from "../../shared/paper-contract";
export { PAPER_SYMBOLS as paperSymbols, isPaperSymbol, type PaperSide, type PaperSymbol } from "../../shared/paper-contract";

export function readPaperIntent(search: string): {symbol: PaperSymbol; side: PaperSide} {
  const params = new URLSearchParams(search);
  const symbol = params.get("papier");
  return {symbol:isPaperSymbol(symbol) ? symbol : "BTCUSDT", side:params.get("kierunek")==="sell" ? "sell" : "buy"};
}

export function paperIntentPath(symbol: PaperSymbol, side: PaperSide) {
  return workspacePaths.orders + "?" + new URLSearchParams({papier:symbol,kierunek:side});
}
