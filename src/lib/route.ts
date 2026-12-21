import { useEffect, useState } from "react";

export type Route = "folio" | "ledger" | "accounts" | "more" | "capture" | "review" | "paste" | "trash";

const ROUTES: Route[] = ["folio", "ledger", "accounts", "more", "capture", "review", "paste", "trash"];

function read(): { route: Route; query: URLSearchParams } {
  const [path, qs] = location.hash.replace(/^#\/?/, "").split("?");
  const route = (ROUTES.includes(path as Route) ? path : "folio") as Route;
  return { route, query: new URLSearchParams(qs ?? "") };
}

export function useRoute() {
  const [state, setState] = useState(read);
  useEffect(() => {
    const on = () => setState(read());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return state;
}

export function go(route: Route, query?: Record<string, string>) {
  const qs = query ? `?${new URLSearchParams(query)}` : "";
  location.hash = route === "folio" && !qs ? "/" : `/${route}${qs}`;
}
