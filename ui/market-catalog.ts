export type Instrument = {
  symbol: string;
  baseAsset: string;
  quoteAsset: string;
  contractType: string;
};

export const validSymbol = (symbol: unknown): symbol is string =>
  typeof symbol === "string" && /^[\p{L}\p{N}_-]{2,40}$/u.test(symbol);

export function asInstruments(input:unknown): Instrument[] {
  const payload=input as {instruments?:unknown};
  if (!payload || !Array.isArray(payload.instruments)) throw new TypeError("Invalid catalog response");
  const seen=new Set<string>();
  const records: Instrument[]=[];
  for(const item of payload.instruments) {
    if(!item || typeof item!=="object" || !validSymbol(item.symbol) || typeof item.baseAsset!=="string" ||
      typeof item.quoteAsset!=="string" || typeof item.contractType!=="string" || seen.has(item.symbol))continue;
    const {symbol,baseAsset,quoteAsset,contractType}=item;
    seen.add(symbol);
    records.push({symbol,baseAsset,quoteAsset,contractType});
  }
  return records;
}

export function formatContract(contractType:string) {
  switch(contractType) {
    case "PERPETUAL": return "Bezterminowy";
    case "CURRENT_QUARTER": return "Bieżący kwartał";
    case "NEXT_QUARTER": return "Następny kwartał";
    case "CURRENT_WEEK": return "Bieżący tydzień";
    case "NEXT_WEEK": return "Następny tydzień";
    case "PERPETUAL_DELIVERING": return "W dostawie";
    default: return contractType;
  }
}
