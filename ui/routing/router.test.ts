import { expect, test } from "bun:test";
import { marketPath, type MarketRoute } from "../market-route";
import { createWorkspaceRouter, resolveRoute } from "./router";

const listed = new Set(["BTCUSDT", "ETHUSDT"]);

function setup(path: string, mobile = false) {
  const events = new EventTarget();
  const location = new URL(path, "https://demo.invalid");
  const historyStack = [{ href: location.href, state: null as unknown }];
  const history: Pick<History, "state" | "pushState" | "replaceState" | "back"> = {
    get state() {
      return historyStack.at(-1)?.state;
    },
    replaceState(state, _title, url) {
      location.href = new URL(String(url), location).href;
      historyStack[historyStack.length - 1] = { href: location.href, state };
    },
    pushState(state, _title, url) {
      location.href = new URL(String(url), location).href;
      historyStack.push({ href: location.href, state });
    },
    back() {
      if (historyStack.length < 2) return;
      historyStack.pop();
      location.href = historyStack.at(-1)!.href;
      events.dispatchEvent(new Event("popstate"));
    },
  };
  const routes: MarketRoute[] = [];
  const focus: string[] = [];
  const titles: string[] = [];
  let layoutUpdates = 0;
  const router = createWorkspaceRouter(
    {
      listed,
      link: (path) => path,
      commit: (route) => routes.push(route),
      setTitle: (value) => titles.push(value),
      focus: (id) => focus.push(id),
      sheet: () => mobile,
      syncLayout: () => layoutUpdates++,
    },
    Object.assign(events, { location, history }),
  );
  const unmount = router.mount();
  return {
    router,
    location,
    routes,
    focus,
    titles,
    unmount,
    history,
    historyStack,
    layoutUpdates: () => layoutUpdates,
  };
}

test("canonical paths and predictable fallback for unknown instruments", () => {
  for (const path of ["/rynki/XYZUSDT", "/rynki/%", "/rynki/%2F", "/rynki/BTCUSDT/x"]) {
    expect(resolveRoute(path, listed)).toEqual({ kind: "markets" });
  }
  expect(resolveRoute("/unknown", listed)).toEqual({ kind: "home" });
  const demo = setup("/rynki/ethusdt/?uklad=obecny#wykres");
  expect(demo.location.pathname + demo.location.search + demo.location.hash).toBe(
    "/rynki/ETHUSDT?uklad=obecny#wykres",
  );
  expect(demo.historyStack).toHaveLength(1);
});

test("mobile instrument: preserve query, share href, close with back, restore heading", async () => {
  const query = "?uklad=nastepny-z-boksami&szerokosc=pelna&chart=canvas";
  const demo = setup("/rynki/" + query, true);
  const path = marketPath("ETHUSDT");
  expect(demo.router.href(path)).toBe(path + query);
  demo.router.navigate(path);
  demo.router.navigate(path);
  await Promise.resolve();
  expect(demo.historyStack).toHaveLength(2);
  expect(demo.focus).toEqual(["market-sheet-title"]);
  expect(demo.titles.at(-1)).toContain("ETHUSDT");
  demo.router.close();
  await Promise.resolve();
  expect(demo.routes.at(-1)).toEqual({ kind: "markets" });
  expect(demo.focus.at(-1)).toBe("market-directory-title");
  expect(demo.layoutUpdates()).toBe(3);
  expect(demo.location.pathname + demo.location.search).toBe("/rynki" + query);
  expect(demo.historyStack).toHaveLength(1);
});

test("closing a direct link replaces it and stale navigation cannot steal focus", async () => {
  const demo = setup("/rynki/BTCUSDT?szerokosc=marginesy");
  await Promise.resolve();
  expect(demo.focus).toEqual(["instrument-page-title"]);
  demo.router.close();
  expect(demo.location.pathname + demo.location.search).toBe("/rynki?szerokosc=marginesy");
  expect(demo.historyStack).toHaveLength(1);
  demo.router.navigate("/analityka");
  await Promise.resolve();
  expect(demo.focus).toEqual(["instrument-page-title", "analytics-title"]);
  demo.router.navigate("/czat");
  demo.unmount();
  demo.history.back();
  await Promise.resolve();
  expect(demo.routes.at(-1)).toEqual({ kind: "chat" });
  expect(demo.focus.at(-1)).toBe("analytics-title");
});

test("do not intercept modifiers, canceled clicks or middle buttons", () => {
  const demo = setup("/");
  let prevented = 0;
  for (const patch of [
    { ctrlKey: true },
    { metaKey: true },
    { altKey: true },
    { shiftKey: true },
    { button: 1 },
    { defaultPrevented: true },
    {},
  ]) {
    demo.router.open(
      {
        button: 0,
        ctrlKey: false,
        altKey: false,
        metaKey: false,
        shiftKey: false,
        defaultPrevented: false,
        ...patch,
        preventDefault() {
          prevented++;
        },
      },
      "/rynki",
    );
  }
  expect(prevented).toBe(1);
  expect(demo.historyStack).toHaveLength(2);
});
