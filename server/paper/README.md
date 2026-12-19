# Trading Lab: testowy handel w Bun + SQLite

Paczka publiczna ma wyłącznie symulator. Nie obsługuje kont giełdowych, dźwigni, pozycji krótkich, przelewów, zleceń oczekujących ani handlu prawdziwymi środkami. `PAPER_EXECUTION_MODE` w tej paczce akceptuje tylko `paper`; osobny prywatny silnik Binance Futures Demo nie jest tu instalowany ani aktywowany. Klient nie wybiera typu wykonania i nie wysyła ceny.

## Start i testy

Wymagany jest Bun i zbudowany frontend z tego repozytorium. Bez konta i bez kluczy:

```sh
npm ci
npm run build
npm run test:paper
npm run paper
```

Domyślnie: `http://127.0.0.1:3000/`, `.data/paper.sqlite`, `dist/`. `PAPER_PORT` zmienia port, `PAPER_DB` wskazuje plik bazy, `PAPER_DIST` wskazuje zbudowany frontend. `/api/paper/health` odpowiada, gdy proces jest uruchomiony; nie sprawdza giełdy ani prywatnych danych. Odizolowany fixture do E2E: `PAPER_TEST_PORT=39246 bun run server/paper/dev-fixture.ts`; używa tylko loopbacku, bazy w pamięci, stałych cen i żadnej sieci giełdowej. Nie publikuj go jako wersji produkcyjnej.

Dla wdrożenia ustaw `PAPER_HOST=0.0.0.0`, `PAPER_PORT`, pełne `PAPER_ORIGIN=https://twoja-domena` i `PAPER_DB` na **trwałym lokalnym wolumenie** dostępnym tylko procesowi. Terminacja TLS i frontend `dist/` oraz API muszą mieć **to samo publiczne pochodzenie**. Reverse proxy musi przekazywać SSE bez buforowania, z timeoutem dłuższym niż heartbeat (8 s). Serwer limituje sesje i liczbę połączeń; jeden proces na bazę. Ulotny system plików lub osobny czysto statyczny hosting nie zastępuje Bun/SQLite. Wersja statyczna pozostaje bez wykonania.

## Zachowanie

- Portfel startuje z 10 000 testowych USDT. Obsługiwane są BTCUSDT, ETHUSDT i SOLUSDT. Testowa transakcja rozlicza się po ostatniej świeżej publicznej cenie transakcji Binance Spot (`aggTrades`), bez prowizji, poślizgu i rzeczywistej realizacji na rynku. Bez świeżej ceny (maksymalnie 15 s) serwer odrzuca zlecenie i nie zmienia portfela. Opóźniona cena z UI nie jest używana.
- Ilość, cena i pieniądze są liczbami całkowitymi o skali 8 miejsc dziesiętnych. Przy zakupie wartość zaokrąglana jest w górę, przy sprzedaży w dół do najmniejszej jednostki. Sprzedaż rozpoznaje zrealizowany PnL według średniego kosztu; zamknięta pozycja zachowuje tę wartość. Nie wyliczamy zysku niezrealizowanego ze starych cen.
- Portfel identyfikuje losowe ciasteczko `HttpOnly`, `SameSite=Strict`, w HTTPS również `Secure`; nie jawny sekret w `localStorage`. Ciasteczko wygasa po 7 dniach, wcześniejsze dane nie są odzyskiwane po jego usunięciu. Transakcje wymagają `Origin` zgodnego z serwerem i JSON. Przeglądarka może przechowywać wyłącznie niezabezpieczające preferencje i identyfikator intencji.
- `GET /api/paper/session` otwiera/wznawia sesję. `POST /api/paper/orders` przyjmuje `symbol`, `side` (`buy`/`sell`), `quantity` (string), `idempotencyKey` i opcjonalnie `expectedPortfolioId` z aktywnego portfela. Powtórzenie identycznej intencji oddaje to samo wykonanie bez kolejnego zapisu; zmiana parametrów przy tym samym identyfikatorze jest odrzucana. Weryfikacja `expectedPortfolioId` nie pozwala potwierdzić starej intencji po podmianie sesji na inną.
- Saldo, pozycja, wykonanie i wpis w outboksie zapisują się w jednej transakcji SQLite. Dopiero po zatwierdzeniu `GET /api/paper/events` (SSE) powiadamia karty o wersjonowanej migawce portfela. Przy reconnect serwer odtwarza do 24 migawek albo wysyła najnowszą migawkę; klient nie potrzebuje pełnej historii, aby się zsynchronizować. Kolejka klienta jest ograniczona, nadmiar zastępuje najnowsza migawka. 5-minutowy limit połączenia i heartbeat utrzymują przewidywalne działanie.
- Maksymalnie 512 równocześnie przechowywanych niewygasłych sesji, 512 rozliczonych transakcji na sesję i 64 transmisje SSE (4 na sesję). Odczyt portfela zawiera ostatnie 24 wykonania; rejestr wcześniejszych identyfikatorów pozostaje dla idempotencji do wygaśnięcia sesji. Zapis i tworzenie sesji są limitowane.
