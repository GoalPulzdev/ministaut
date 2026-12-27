// Push alerts: more free seats, or a field running low.
// The browser's push endpoint is the only identifier; no account or e-mail.
import { DB, KEY } from "./data.mjs";
import { isPlayed, sectionName } from "./models.mjs";

const $ = (id) => document.getElementById(id);
// The page tells which event is open and how many seats a field has now.
let open = () => ({ match: null, row: () => null, code: null });
export const connectAlerts = (source) => (open = source);
const PUSH_API = DB + "/functions/v1/ministaut-push";
const VAPID_PUBLIC =
  "BE_by4P9-2fSKhyeBm6Ka5VT4NWNi-xwS8PauHY0twQ9dHns-0sWaGIiD_CCdhbxneMmBkhu0Kair0001wia3as";
const SECTION_THRESHOLDS = [10, 25, 50, 100];
let pushState = { endpoint: null, alerts: [] };
const pushSupported = () =>
  typeof navigator !== "undefined" &&
  "serviceWorker" in navigator &&
  typeof window !== "undefined" &&
  "PushManager" in window &&
  "Notification" in window;
function vapidBytes(key) {
  const raw = atob(
    key.replace(/-/g, "+").replace(/_/g, "/") +
      "=".repeat((4 - (key.length % 4)) % 4),
  );
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
async function pushCall(body) {
  const res = await fetch(PUSH_API, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: KEY },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new Error(data.error || "Varseltjenesten svarte " + res.status);
  return data;
}
async function pushRegistration() {
  return navigator.serviceWorker.register(new URL("../sw.js", import.meta.url));
}
async function pushSubscription(ask) {
  const reg = await pushRegistration();
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub && ask) {
    if ((await Notification.requestPermission()) !== "granted")
      throw new Error(
        "Varsler er blokkert i nettleseren. Tillat varsler for siden og prøv igjen.",
      );
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: vapidBytes(VAPID_PUBLIC),
    });
  }
  return sub;
}
export async function loadPushState() {
  if (!pushSupported() || Notification.permission !== "granted") return;
  try {
    const sub = await pushSubscription(false);
    if (!sub) return;
    const data = await pushCall({ action: "list", subscription: sub.toJSON() });
    pushState = { endpoint: sub.endpoint, alerts: data.alerts || [] };
    renderAlerts();
  } catch {
    /* Alerts are optional; the page works without them. */
  }
}
const hasAlert = (kind, code = "") =>
  pushState.alerts.some(
    (a) =>
      a.match_id === open().match?.id &&
      a.kind === kind &&
      (a.section_code || "") === code,
  );
export function alertStatus(text) {
  $("alertStatus").textContent = text;
}
async function toggleAlert(kind, code = "", threshold = null) {
  const on = hasAlert(kind, code);
  try {
    const sub = await pushSubscription(!on);
    if (!sub)
      throw new Error("Fant ingen varselregistrering i denne nettleseren.");
    const data = await pushCall({
      action: on ? "unsubscribe" : "subscribe",
      subscription: sub.toJSON(),
      match_id: open().match.id,
      kind,
      section_code: code,
      threshold,
    });
    pushState = { endpoint: sub.endpoint, alerts: data.alerts || [] };
    alertStatus(
      on
        ? "Varsel slått av."
        : kind === "release"
          ? "Du får varsel når det blir flere ledige plasser."
          : "Du får varsel når " +
            sectionName(code) +
            " har " +
            threshold +
            " eller færre ledige.",
    );
  } catch (error) {
    alertStatus(error.message || "Kunne ikke endre varselet nå.");
  }
  renderAlerts();
}
export function renderAlerts() {
  const { match, code } = open(),
    button = $("alertRelease");
  const usable =
    !!match &&
    !isPlayed(match) &&
    Date.parse(match.kickoff_at || "") > Date.now();
  button.hidden = !usable;
  if (!usable) return;
  if (!pushSupported()) {
    button.disabled = true;
    button.textContent = "Varsler støttes ikke her";
    if (/iPhone|iPad/.test(navigator.userAgent))
      alertStatus(
        "På iPhone: Del → «Legg til på Hjem-skjerm», og åpne Ministaut derfra.",
      );
    return;
  }
  const on = hasAlert("release");
  button.setAttribute("aria-pressed", String(on));
  button.textContent = on
    ? "Varsel om flere ledige er på"
    : "Varsle meg når det blir flere ledige";
  if (code) renderSectionAlert(code);
}
export function renderSectionAlert(code) {
  const box = $("sectionAlert");
  box.replaceChildren();
  const { match, row: rowOf } = open(),
    row = rowOf(code);
  box.hidden =
    !code ||
    !row ||
    !match ||
    !(Date.parse(match.kickoff_at || "") > Date.now()) ||
    !pushSupported();
  if (box.hidden) return;
  const active = pushState.alerts.find(
    (a) =>
      a.match_id === open().match?.id && a.kind === "section" && a.section_code === code,
  );
  if (active) {
    const off = document.createElement("button");
    off.type = "button";
    off.className = "quiet";
    off.setAttribute("aria-pressed", "true");
    off.textContent =
      "Slå av varsel ved " + active.threshold + " ledige";
    off.addEventListener("click", () => void toggleAlert("section", code));
    box.append(off);
    return;
  }
  const options = SECTION_THRESHOLDS.filter((t) => t < row.free);
  if (!options.length) {
    box.hidden = true;
    return;
  }
  const label = document.createElement("label");
  label.textContent = "Varsle meg når " + sectionName(code) + " har ";
  const select = document.createElement("select");
  select.setAttribute("aria-label", "Antall ledige seter");
  for (const t of options) {
    const o = document.createElement("option");
    o.value = String(t);
    o.textContent = String(t);
    select.append(o);
  }
  select.value = String(options.includes(25) ? 25 : options[0]);
  label.append(select, " eller færre ledige");
  const go = document.createElement("button");
  go.type = "button";
  go.className = "quiet";
  go.textContent = "Slå på";
  go.addEventListener(
    "click",
    () => void toggleAlert("section", code, Number(select.value)),
  );
  box.append(label, go);
}
export const toggleRelease = () => toggleAlert("release");
