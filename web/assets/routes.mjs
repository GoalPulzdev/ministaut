// Which page is open. Old links (?lag=, ?kamp=) keep working; lists have ?side=.
const PAGES = new Set(["kamper", "sesongkort", "historikk"]);
const KEY = /^[A-Za-z0-9_-]{8,100}$/;

/** page "event" shows one event; without a key it is the most relevant one now. */
export function readRoute(search) {
  const query = new URLSearchParams(search);
  const key = query.get("kamp"),
    page = query.get("side");
  if (KEY.test(key || "")) return { page: "event", key };
  return { page: PAGES.has(page) ? page : "event", key: null };
}
export function routeHref({ page, key }, team) {
  const query = new URLSearchParams({
    lag: team === "women" ? "kvinner" : "rbk",
  });
  if (page !== "event") query.set("side", page);
  else if (key) query.set("kamp", key);
  return "?" + query;
}
/** The menu item that belongs to the open page. */
export function activeNav({ page, key }, seasonPass) {
  if (page !== "event") return page;
  return key ? (seasonPass ? "sesongkort" : "kamper") : "oversikt";
}
