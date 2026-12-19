import { onCleanup, onMount } from "solid-js";
import { createSolidStore } from "@adsq/solid-signal-store";
import type { AccountSummary } from "../workspace-account";
import { PaperClient, readPaperRetry, type PaperEventStatus, type PaperPortfolio } from "./client";

type Status = "loading" | "ready" | "unavailable";
const fmt = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 2 });
const source = "Symulator Trading Lab";
const openHint = "Połącz portfel w zakładce Zlecenia.";

export function createPaperWorkspaceAccount() {
  const box = createSolidStore({
    readiness:"loading" as Status, stream:"connecting" as PaperEventStatus, portfolio:null as PaperPortfolio|null,
    pending:"none" as "none"|"sending"|"uncertain", notice:"",
  }, "paper-workspace-account");
  const s = box.store, d = s.$draft;
  const client = new PaperClient();
  let active = true;
  let refreshJob: Promise<PaperPortfolio> | null = null;
  let connectedOnce = false;
  function reconcile(portfolio: PaperPortfolio) {
    if (!active) return;
    const previous = s.portfolio();
    if (previous && (previous.portfolioId !== portfolio.portfolioId || previous.version >= portfolio.version)) return;
    box.batch(() => {
      d.portfolio = portfolio;
      d.readiness = "ready";
      if (!previous) d.pending = readPaperRetry(portfolio.portfolioId) ? "uncertain" : "none";
    });
  }
  function watch() {
    client.watch({
      status(status) {
        if (!active) return;
        d.stream = status;
        if (status === "connected") connectedOnce = true;
        if (status === "unavailable") {
          box.batch(() => { d.readiness = "unavailable"; d.portfolio = null; d.pending = "none"; });
        } else if (status === "retrying" && !connectedOnce && !s.portfolio()) {
          d.readiness = "unavailable";
        }
      },
      portfolio:reconcile,
    });
  }
  // Existing authenticated sessions are read via SSE. No new portfolio is opened
  // on the Dashboard (GET /session can initialize SQLite), only in Zlecenia.
  onMount(watch);
  onCleanup(() => { active = false; client.dispose(); box.destroy(); });
  function refresh(): Promise<PaperPortfolio> {
    if (refreshJob) return refreshJob;
    if (!s.portfolio()) d.readiness = "loading";
    refreshJob = client.session().then(portfolio => {
      if (!active) return portfolio;
      const previous = s.portfolio();
      if (!previous || previous.portfolioId !== portfolio.portfolioId) {
        box.batch(() => {
          d.portfolio = portfolio;
          d.readiness = "ready";
          d.pending = readPaperRetry(portfolio.portfolioId) ? "uncertain" : "none";
          d.notice = "";
        });
        watch();
      } else {
        reconcile(portfolio);
        d.readiness = "ready";
      }
      return s.portfolio() ?? portfolio;
    }).catch(error => {
      if (active && !s.portfolio()) d.readiness = "unavailable";
      throw error;
    }).finally(() => { refreshJob = null; });
    return refreshJob;
  }
  const summary: AccountSummary = {
    source,
    get balance() {
      const account = s.portfolio();
      if (!account || s.readiness() !== "ready") return null;
      return fmt.format(Number(account.cash)) + " " + account.currency;
    },
    get loading() { return s.readiness() === "loading"; },
    get stale() { return s.stream() !== "connected"; },
    get active() {
      return s.readiness() === "ready"
        ? {value:"Brak", note:"Symulator realizuje tylko zlecenia rynkowe."}
        : {value:s.readiness()==="loading"?"Sprawdzam…":"Niedostępne", note:openHint};
    },
    get pending() {
      if (s.readiness() !== "ready") return {value:"Niedostępne",note:openHint};
      if (s.pending() === "sending") return {value:"W toku",note:"Symulator zapisuje transakcję."};
      if (s.pending() === "uncertain") return {value:"Do sprawdzenia",note:"Brak potwierdzenia zapisu w tej karcie."};
      return {value:"Bez oczekujących",note:"Brak lokalnych operacji oczekujących na odpowiedź."};
    },
    get history() {
      const portfolio = s.portfolio();
      if (s.readiness() !== "ready" || !portfolio) return {value:"Niedostępna",note:openHint};
      const latest = portfolio.fills[0];
      return latest
        ? {value:String(portfolio.fills.length),note:(latest.side==="buy"?"Kupno":"Sprzedaż")+" · "+latest.symbol}
        : {value:"Brak",note:"Nie zapisano jeszcze transakcji."};
    },
    get notices() {
      if (s.pending() === "uncertain") return [{label:"Transakcja testowa",text:"Wynik zapisu jest niepotwierdzony. Sprawdź bieżący stan w Zleceniach."}];
      if (s.notice()) return [{label:"Portfel testowy",text:s.notice()}];
      if (s.readiness() === "ready" && s.stream() === "retrying") return [{label:"Połączenie z portfelem",text:"Ponawiam połączenie. Widoczny jest ostatni odczyt."}];
      return [];
    },
  };
  return {
    s, summary, refresh, reconcile,
    invalidate: () => { box.batch(() => { d.readiness = "unavailable"; d.portfolio = null; d.pending = "none"; }); },
    markPending: (status: "none"|"sending"|"uncertain") => { d.pending = status; },
    notice: (message: string) => { d.notice = message; },
  };
}
export type PaperWorkspaceAccount = ReturnType<typeof createPaperWorkspaceAccount>;
