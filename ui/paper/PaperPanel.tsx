import { For, Show, onCleanup, onMount } from "solid-js";
import { createSolidStore } from "@adsq/solid-signal-store";
import { Button, Input, Select, Toggle } from "../controls";
import { SurfaceDialog } from "../BottomSheet";
import {
  PaperClient, paperQuantity, PaperTransportError, readPaperRetry, savePaperRetry,
  type PaperEventStatus, type PaperFill, type PaperOrder, type PaperPortfolio,
} from "./client";
import {isPaperSymbol, paperSymbols, readPaperIntent, type PaperSide, type PaperSymbol} from "./intent";
import "./paper.css";

type PaperState = {
  readiness: "loading" | "ready" | "unavailable";
  stream: PaperEventStatus;
  portfolio: PaperPortfolio | null;
  symbol: PaperSymbol;
  side: PaperSide;
  quantity: string;
  pending: PaperOrder | null;
  status: "idle" | "confirm" | "sending" | "uncertain";
  message: string;
  error: string;
};

const errorCopy: Record<string, string> = {
  QUOTE_UNAVAILABLE: "Brak świeżej ceny Binance Spot. Nie zapisano transakcji.",
  INVALID_ORDER: "Sprawdź instrument i ilość. Nie zapisano transakcji.",
  INSUFFICIENT_FUNDS: "Za mało wirtualnych USDT.",
  INSUFFICIENT_POSITION: "Nie masz wystarczającej ilości tego instrumentu w portfelu.",
  IDEMPOTENCY_CONFLICT: "Zlecenie ma sprzeczny identyfikator. Odśwież stan portfela, zanim spróbujesz ponownie.",
  PORTFOLIO_CHANGED: "Portfel zmienił się w innej karcie. Odczytaj bieżącą sesję przed nowym zleceniem.",
  SESSION_REQUIRED: "Sesja portfela wygasła. Odczytaj ją ponownie przed wysłaniem zlecenia.",
  RATE_LIMIT: "Za dużo prób. Odczekaj chwilę.",
};

const fmt = (value: string) => value.replace(".", ",");
const stamp = new Intl.DateTimeFormat("pl-PL", {dateStyle:"short", timeStyle:"medium"});
const uncertainCopy = "Nie ma potwierdzenia zapisu. Ponów to samo zlecenie bez ryzyka powielenia albo sprawdź historię.";
const sideName = (side: PaperSide) => side === "buy" ? "Kupno" : "Sprzedaż";

export default function PaperPanel() {
  const client = new PaperClient();
  const intent = readPaperIntent(window.location.search);
  const state = createSolidStore<PaperState>({
    readiness:"loading", stream:"connecting", portfolio:null,
    symbol:intent.symbol, side:intent.side, quantity:"", pending:null, status:"idle", message:"", error:"",
  }, "paper-order-panel");
  const s = state.store, draft = s.$draft;
  let active = true;
  let refreshing = false;
  onMount(() => { void refresh(true); });
  onCleanup(() => { active = false; client.dispose(); state.destroy(); });

  function reconcile(portfolio: PaperPortfolio) {
    const current = s.portfolio();
    if (active && current?.portfolioId === portfolio.portfolioId && portfolio.version > current.version) {
      draft.portfolio = portfolio;
    }
  }

  async function refresh(showLoading = false) {
    if (refreshing) return;
    refreshing = true;
    if (showLoading) draft.readiness = "loading";
    try {
      const portfolio = await client.session();
      if (!active) return;
      const previous = s.portfolio();
      if (s.readiness() !== "ready" || previous?.portfolioId !== portfolio.portfolioId) {
        const retry = readPaperRetry(portfolio.portfolioId);
        state.batch(() => {
          draft.portfolio = portfolio;
          draft.readiness = "ready";
          draft.pending = retry;
          draft.status = retry ? "uncertain" : "idle";
          draft.error = retry ? uncertainCopy : "";
          if (previous && previous.portfolioId !== portfolio.portfolioId) {
            draft.message = "Odczytano inną sesję portfela. Nie ponowiłem poprzedniego zlecenia.";
          }
        });
        if (!retry) savePaperRetry(null);
        client.watch({
          status(status) { if (active) draft.stream = status; },
          portfolio:reconcile,
        });
      } else {
        reconcile(portfolio);
        draft.message = "Odczytano bieżący stan portfela.";
      }
    } catch {
      if (!active) return;
      if (s.readiness() === "ready") draft.error = "Nie udało się odczytać bieżącego stanu. Wyświetlam ostatni zapis.";
      else draft.readiness = "unavailable";
    } finally {
      refreshing = false;
    }
  }

  function preview(event: SubmitEvent) {
    event.preventDefault();
    if (s.readiness() !== "ready" || s.status() !== "idle") return;
    const portfolioId = s.portfolio()?.portfolioId;
    if (!portfolioId) return;
    const quantity = paperQuantity(s.quantity());
    if (!quantity) {
      draft.error = "Podaj dodatnią ilość do 10 000, z maksymalnie ośmioma miejscami po przecinku.";
      return;
    }
    draft.message = "";
    draft.error = "";
    draft.pending = {symbol:s.symbol(), side:s.side(), quantity, idempotencyKey:crypto.randomUUID(),expectedPortfolioId:portfolioId};
    draft.status = "confirm";
  }

  function cancel() {
    if (s.status() !== "confirm") return;
    draft.pending = null;
    draft.status = "idle";
    queueMicrotask(() => document.getElementById("paper-preview")?.focus({preventScroll:true}));
  }

  function completed(fill: PaperFill) {
    draft.quantity = "";
    draft.pending = null;
    draft.status = "idle";
    draft.message = `${sideName(fill.side)} · ${fmt(fill.quantity)} ${fill.symbol} · ${fmt(fill.price)} USDT za jednostkę. Zapisano w symulacji.`;
    queueMicrotask(() => document.getElementById("paper-quantity")?.focus({preventScroll:true}));
  }

  async function execute() {
    const pending = s.pending();
    if (!pending || (s.status() !== "confirm" && s.status() !== "uncertain") || s.readiness() !== "ready") return;
    draft.status = "sending";
    draft.error = "";
    savePaperRetry(pending);
    try {
      const result = await client.order(pending);
      if (!active) return;
      if (s.portfolio()?.portfolioId !== pending.expectedPortfolioId) return;
      savePaperRetry(null);
      reconcile(result.portfolio);
      completed(result.fill);
    } catch (error) {
      if (!active) return;
      if (!(error instanceof PaperTransportError) || error.uncertain) {
        draft.status = "uncertain";
        draft.error = uncertainCopy;
        return;
      }
      savePaperRetry(null);
      draft.status = "idle";
      draft.pending = null;
      draft.error = errorCopy[error.code] ?? "Nie udało się wykonać symulacji. Spróbuj ponownie.";
      if (error.code === "SESSION_REQUIRED" || error.code === "PORTFOLIO_CHANGED") draft.readiness = "unavailable";
    }
  }

  return <section class="paper-panel card" aria-labelledby="paper-title">
    <header>
      <span class="paper-badge">Wyłącznie symulacja</span>
      <h2 id="paper-title">Portfel testowy</h2>
      <p>Wirtualne środki. Transakcje zapisują się tylko w tym symulatorze. Nic nie jest wysyłane na giełdę.</p>
    </header>
    <Show when={s.readiness() === "loading"}><p role="status">Sprawdzam dostępność portfela…</p></Show>
    <Show when={s.readiness() === "unavailable"}>
      <p role="status">{s.error() || "Tu działa tylko podgląd rynku. Do zapisu symulowanych transakcji potrzebny jest serwer Bun."}</p>
      <Button type="button" onClick={()=>void refresh(true)}>Sprawdź połączenie</Button>
    </Show>
    <Show when={s.readiness() === "ready" && s.portfolio()}>{portfolio=>
      <>
        <div class="paper-status">
          <div><small>Wirtualne saldo</small><strong>{fmt(portfolio().cash)} USDT</strong></div>
          <div><small>Synchronizacja portfela</small>
            <span>{s.stream() === "connected" ? "Połączono" : s.stream() === "connecting" ? "Łączenie…" : "Ponawiam połączenie"}</span>
          </div>
          <Button type="button" disabled={s.status()==="sending"} onClick={()=>void refresh()}>Odśwież portfel</Button>
        </div>
        <div class="paper-grid">
          <div class="paper-ticket" aria-busy={s.status() === "sending"}>
            <h3>Symuluj zlecenie rynkowe</h3>
            <form onSubmit={preview}>
              <fieldset disabled={s.status() !== "idle"}>
                <legend class="paper-hide-visually">Parametry zlecenia</legend>
                <div class="paper-sides" role="group" aria-label="Kierunek">
                  <Toggle type="button" aria-pressed={s.side()==="buy"} onClick={()=>{draft.side="buy";}}>Kup</Toggle>
                  <Toggle type="button" aria-pressed={s.side()==="sell"} onClick={()=>{draft.side="sell";}}>Sprzedaj</Toggle>
                </div>
                <label for="paper-symbol">Instrument</label>
                <Select id="paper-symbol" value={s.symbol()} onChange={event=>{
                  if (isPaperSymbol(event.currentTarget.value)) draft.symbol=event.currentTarget.value;
                }}>
                  <For each={paperSymbols}>{symbol=><option value={symbol}>{symbol}</option>}</For>
                </Select>
                <label for="paper-quantity">Ilość w jednostkach instrumentu</label>
                <Input id="paper-quantity" inputmode="decimal" autocomplete="off" type="text" maxLength={19}
                  required value={s.quantity()} onInput={event=>{draft.quantity=event.currentTarget.value;}} />
                <Button id="paper-preview" type="submit">{s.side()==="buy" ? "Sprawdź kupno" : "Sprawdź sprzedaż"}</Button>
              </fieldset>
            </form>
            <Show when={s.pending()}>{pending=>
              <SurfaceDialog open={s.status() !== "uncertain"} inlineWhenClosed labelledBy="paper-confirm-title"
                title={sideName(pending().side) + " · " + fmt(pending().quantity) + " " + pending().symbol}
                onDismiss={s.status() === "confirm" ? cancel : undefined}>
               <div class="paper-confirm">
                <Show when={s.status() === "uncertain"}>
                  <h4>{sideName(pending().side)} · {fmt(pending().quantity)} {pending().symbol}</h4>
                </Show>
                <Show when={s.error()}><p class="paper-error" role="alert">{s.error()}</p></Show>
                <p>Symulacja użyje świeżej ceny publicznej Binance Spot pobranej przez serwer w chwili potwierdzenia.</p>
                <div>
                  <Button type="button" disabled={s.status()==="sending"} onClick={()=>void execute()}>
                    {s.status()==="uncertain" ? "Ponów to samo zlecenie" : s.status()==="sending" ? "Zapisuję symulację…" : "Potwierdź symulację"}
                  </Button>
                  <Show when={s.status()==="confirm"}><Button type="button" onClick={cancel}>Wróć</Button></Show>
                </div>
               </div>
              </SurfaceDialog>
            }</Show>
            <Show when={s.error()&&!s.pending()}><p class="paper-error" role="alert">{s.error()}</p></Show>
            <Show when={s.message()}><p role="status">{s.message()}</p></Show>
          </div>
          <div class="paper-ledger">
            <section aria-labelledby="paper-positions-title">
              <h3 id="paper-positions-title">Pozycje</h3>
              <For each={portfolio().positions} fallback={<p>Brak otwartych pozycji.</p>}>{position=>
                <div class="paper-position">
                  <strong>{position.symbol}</strong>
                  <span>{fmt(position.quantity)} jedn.</span>
                  <small>Koszt: {fmt(position.costBasis)} USDT · Wynik: {fmt(position.realizedPnl)} USDT</small>
                </div>
              }</For>
            </section>
            <section aria-labelledby="paper-history-title">
              <h3 id="paper-history-title">Ostatnie wykonania</h3>
              <For each={portfolio().fills.slice(0,20)} fallback={<p>Nie zapisano jeszcze żadnej transakcji.</p>}>{fill=>
                <div class="paper-position">
                  <strong>{sideName(fill.side)} · {fill.symbol}</strong>
                  <span>{fmt(fill.quantity)} jedn.</span>
                  <small>Cena: {fmt(fill.price)} USDT · Wartość: {fmt(fill.notional)} USDT</small>
                  <small>{fill.source === "fixture" ? "Cena kontrolna · " : ""}{stamp.format(fill.at)}</small>
                </div>
              }</For>
            </section>
          </div>
        </div>
      </>
    }</Show>
  </section>;
}
