/** Public portfolio edition: anonymous read-only Spot origins, and nothing else. */
export const spotRestOrigin = "https://data-api.binance.vision";
export const spotWebSocketOrigin = "wss://stream.binance.vision";
export const publicMarketPolicy = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self' " + spotRestOrigin + " " + spotWebSocketOrigin,
  "font-src 'self'",
  "worker-src 'self'",
  "script-src 'self'",
  "base-uri 'none'",
  "form-action 'self'",
].join("; ");
