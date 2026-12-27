// The time axis under the map: geometry, labels and which scan is chosen.
const HOUR = 3_600_000;

/** Index of the scan closest to a moment; times are sorted. */
export function nearestIndex(times, at) {
  let best = -1;
  for (let i = 0; i < times.length; i++)
    if (best < 0 || Math.abs(times[i] - at) < Math.abs(times[best] - at))
      best = i;
  return best;
}
/** Arrows move one scan, Page keys one day. Null for keys the timeline ignores. */
export function keyStep(times, index, key) {
  const last = times.length - 1;
  const day = (sign) => {
    const goal = times[index] + sign * 24 * HOUR;
    const next = nearestIndex(times, goal);
    return next === index
      ? Math.max(0, Math.min(last, index + sign))
      : next;
  };
  switch (key) {
    case "ArrowLeft":
    case "ArrowDown":
      return Math.max(0, index - 1);
    case "ArrowRight":
    case "ArrowUp":
      return Math.min(last, index + 1);
    case "PageDown":
      return day(-1);
    case "PageUp":
      return day(1);
    case "Home":
      return 0;
    case "End":
      return last;
    default:
      return null;
  }
}
/** From zero when the fall is large; otherwise a cut-out, never above the venue's seats. */
export function axis(values, seats) {
  const min = Math.min(...values),
    max = Math.max(...values);
  if (min <= max * 0.6) return { lo: 0, hi: Math.min(seats, max * 1.06) };
  const pad = Math.max(3, (max - min) * 0.18);
  return { lo: Math.max(0, min - pad), hi: Math.min(seats, max + pad) };
}
/** Which end of the baseline has room for its value: the line must not run through it. */
export const floorSide = (points, base, width) =>
  points.some(([px, py]) => px < Math.min(80, width / 4) && py > base - 24)
    ? "end"
    : "start";
const oslo = (value, options) =>
  new Intl.DateTimeFormat("nb-NO", {
    timeZone: "Europe/Oslo",
    ...options,
  }).format(new Date(value));
export const longDay = (value) => oslo(value, { day: "numeric", month: "long" });
export const shortDay = (value) =>
  oslo(value, { day: "numeric", month: "short" }).replace(/\.$/, "");
export const clock = (value) =>
  oslo(value, { hour: "2-digit", minute: "2-digit" }).replace(":", ".");

/** How long before kickoff, in whole hours or days. */
export const leadTime = (hours) =>
  hours < 48
    ? Math.round(hours) + (Math.round(hours) === 1 ? " time" : " timer")
    : Math.round(hours / 24) + " dager";
/** When a scan was taken, told against kickoff when there is one. */
export function momentLabel(observedAt, kickoffAt) {
  const left = (Date.parse(kickoffAt || "") - Date.parse(observedAt)) / HOUR;
  if (!Number.isFinite(left))
    return longDay(observedAt) + " kl. " + clock(observedAt);
  const when =
    left < 0
      ? left > -0.5
        ? "ved avspark"
        : "etter avspark"
      : left < 1
        ? "rett før avspark"
        : leadTime(left) + " før avspark";
  return longDay(observedAt) + ", " + when;
}
/** Up to n scans spread evenly over the fall in free seats. Empty when little changed. */
export function filmScans(records, n) {
  if (records.length < 3) return [];
  const first = records[0].available_seated,
    last = records.at(-1);
  const fall = first - last.available_seated;
  if (!(fall >= first * 0.1)) return [];
  const picked = [records[0]];
  for (let i = 1; i < n - 1; i++) {
    const goal = first - (fall * i) / (n - 1);
    const hit = records.find((r) => r.available_seated <= goal);
    if (hit && !picked.includes(hit) && hit !== last) picked.push(hit);
  }
  picked.push(last);
  return picked;
}

/**
 * Draws the timeline and lets the reader pick a scan by dragging or with the keyboard.
 * parts are index ranges without holes. Returns { show(index) } to move the handle.
 */
export function drawTimeline(
  target,
  { records, parts, kickoff, forecast, seats, index, fmt, onPick },
) {
  const W = Math.max(280, Math.round(target.clientWidth || 640)),
    H = 170,
    side = 14,
    top = 40,
    bottom = 32;
  const times = records.map((r) => Date.parse(r.observed_at)),
    values = records.map((r) => r.available_seated);
  const k = Date.parse(kickoff || ""),
    projected = forecast?.status === "projected" && k > times.at(-1);
  const t0 = times[0],
    t1 = Math.max(projected ? k : times.at(-1), t0 + 1);
  const { lo, hi } = axis(
    projected ? [...values, forecast.low, forecast.high] : values,
    seats,
  );
  const x = (t) => side + ((t - t0) / (t1 - t0)) * (W - 2 * side),
    y = (v) => top + ((hi - v) / Math.max(1, hi - lo)) * (H - top - bottom);
  const point = (i) => x(times[i]).toFixed(1) + " " + y(values[i]).toFixed(1);
  const line = parts
    .map(([from, to]) => {
      let d = "M" + point(from);
      for (let i = from + 1; i < to; i++) d += "L" + point(i);
      return to - from === 1 ? d + "h0.1" : d;
    })
    .join("");
  const base = H - bottom,
    played = Number.isFinite(k) && Math.abs(k - times.at(-1)) < HOUR;
  const end = projected || played ? "Avspark" : shortDay(times.at(-1));
  let svg =
    `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">` +
    `<line x1="${side}" x2="${W - side}" y1="${base}" y2="${base}" stroke="#7a7a7a"/>`;
  if (projected) {
    const from = point(times.length - 1),
      px = x(k).toFixed(1);
    svg +=
      `<path d="M${from}L${px} ${y(forecast.high).toFixed(1)}V${y(forecast.low).toFixed(1)}Z" fill="#fff" fill-opacity=".16"/>` +
      `<path d="M${px} ${y(forecast.high).toFixed(1)}V${y(forecast.low).toFixed(1)}" stroke="#fff" stroke-width="4"/>`;
  }
  if (lo > 0) {
    const anchor = floorSide(
      times.map((t, i) => [x(t), y(values[i])]),
      base,
      W,
    );
    svg += `<text x="${anchor === "start" ? side : W - side}" y="${base - 6}" text-anchor="${anchor}" fill="#cfcfcf" font-size="14">${fmt(Math.round(lo))}</text>`;
  }
  svg +=
    `<path d="${line}" fill="none" stroke="#dfc38d" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>` +
    `<text x="${side}" y="${H - 9}" fill="#cfcfcf" font-size="15">${shortDay(t0)}</text>` +
    `<text x="${W - side}" y="${H - 9}" text-anchor="end" fill="#cfcfcf" font-size="15">${end}</text>` +
    `<line class="hand" y1="${top - 10}" y2="${base}" stroke="#fff" stroke-width="2"/>` +
    `<circle class="knob" r="9" fill="#fff" stroke="#141414" stroke-width="3"/>` +
    `<text class="hand-label" y="22" fill="#fff" font-size="17" font-weight="600"></text></svg>`;
  target.innerHTML = svg;
  const slider = document.createElement("input");
  slider.type = "range";
  slider.min = "0";
  slider.max = "10000";
  slider.setAttribute("aria-label", "Velg tidspunkt for kartet");
  target.append(slider);
  const [hand, knob, label] = ["hand", "knob", "hand-label"].map((c) =>
    target.querySelector("." + c),
  );
  let shown = -1;
  const show = (i) => {
    shown = i;
    const px = x(times[i]),
      py = y(values[i]);
    hand.setAttribute("x1", px);
    hand.setAttribute("x2", px);
    knob.setAttribute("cx", px);
    knob.setAttribute("cy", py);
    const text =
      shortDay(times[i]) +
      " kl. " +
      clock(times[i]) +
      ", " +
      fmt(values[i]) +
      " ledige";
    label.textContent = text;
    const room = 125;
    const anchor = px > W - room ? "end" : px < room ? "start" : "middle";
    label.setAttribute("text-anchor", anchor);
    label.setAttribute(
      "x",
      anchor === "end" ? W - side : anchor === "start" ? side : px,
    );
    slider.value = String(Math.round(((times[i] - t0) / (t1 - t0)) * 10000));
    slider.setAttribute(
      "aria-valuetext",
      momentLabel(records[i].observed_at, null) + ", " + fmt(values[i]) + " ledige",
    );
  };
  const pick = (i) => {
    if (i === shown) return;
    show(i);
    onPick(i);
  };
  slider.addEventListener("input", () => {
    const i = nearestIndex(times, t0 + (slider.value / 10000) * (t1 - t0));
    // Keep the browser's own thumb under the finger; snap when it is released.
    const at = slider.value;
    pick(i);
    slider.value = at;
  });
  slider.addEventListener("change", () => show(shown));
  slider.addEventListener("keydown", (event) => {
    const next = keyStep(times, shown, event.key);
    if (next === null) return;
    event.preventDefault();
    pick(next);
  });
  show(index);
  return { show, lo };
}
