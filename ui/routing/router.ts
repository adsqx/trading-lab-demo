import { marketPath, readMarketRoute, routeTitle, workspacePaths, type MarketRoute } from "../market-route";

type Browser = Pick<EventTarget, "addEventListener" | "removeEventListener"> & {
  location: Pick<Location, "pathname" | "search" | "hash">;
  history: Pick<History, "state" | "pushState" | "replaceState" | "back">;
};
type RouterOptions = {
  listed: ReadonlySet<string>;
  link: (path: string) => string;
  syncLayout: () => void;
  commit: (route: MarketRoute) => void;
  focus: (id: string) => void;
  setTitle: (value: string) => void;
  sheet: () => boolean;
};

export function resolveRoute(pathname: string, listed: ReadonlySet<string>): MarketRoute {
  const route = readMarketRoute(pathname);
  if (!route) return { kind: pathname.startsWith("/rynki/") ? "markets" : "home" };
  if (route.kind === "instrument" && !listed.has(route.symbol)) return { kind: "markets" };
  return route;
}

function heading(route: MarketRoute, sheet: boolean) {
  switch (route.kind) {
    case "home":
      return "trading-home-title";
    case "instrument":
      return sheet ? "market-sheet-title" : "instrument-page-title";
    case "markets":
      return "market-directory-title";
    case "analytics":
      return "analytics-title";
    default:
      return "workspace-route-title";
  }
}

/** History is the source of truth. Renderers don't push URLs or own popstate. */
export function createWorkspaceRouter(options: RouterOptions, browser: Browser = window) {
  const { location, history } = browser;
  let revision = 0;

  function sync(shouldFocus = true) {
    const current = ++revision;
    const route = resolveRoute(location.pathname, options.listed);
    const canonical = route.kind === "instrument" ? marketPath(route.symbol) : workspacePaths[route.kind];
    if (canonical !== location.pathname) {
      history.replaceState(history.state, "", canonical + location.search + location.hash);
    }
    options.syncLayout();
    options.commit(route);
    options.setTitle(routeTitle(route));
    if (shouldFocus) queueMicrotask(() => {
      if (current === revision) options.focus(heading(route, options.sheet()));
    });
  }

  function href(path: string) {
    // Programmatic navigation and native links (including modified clicks) agree.
    const [target, requested] = path.split("?", 2);
    if (!requested && !/[?&](?:papier|kierunek)=/.test(location.search)) {
      return options.link(path + location.search);
    }
    const query = new URLSearchParams(location.search);
    query.delete("papier");
    query.delete("kierunek");
    if (requested) for (const [name, value] of new URLSearchParams(requested)) query.set(name, value);
    const search = query.toString();
    return options.link(target + (search ? "?" + search : ""));
  }

  function navigate(path: string) {
    if (path === location.pathname) return;
    history.pushState({ from: location.pathname }, "", href(path));
    sync();
  }

  function open(
    event: Pick<
      MouseEvent,
      "button" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "defaultPrevented" | "preventDefault"
    >,
    path: string,
  ) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      event.shiftKey
    )
      return;
    event.preventDefault();
    navigate(path);
  }

  function close() {
    if (history.state?.from === workspacePaths.markets) {
      history.back();
      return;
    }
    history.replaceState(null, "", href(workspacePaths.markets));
    sync();
  }

  function mount() {
    sync(false);
    const onPopstate = () => sync();
    browser.addEventListener("popstate", onPopstate);
    return () => {
      revision++;
      browser.removeEventListener("popstate", onPopstate);
    };
  }
  return { href, navigate, open, close, mount };
}

export type WorkspaceRouter = ReturnType<typeof createWorkspaceRouter>;
