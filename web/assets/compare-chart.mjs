// Sales curves laid on top of each other by hours before kickoff.
import { chartDimensions } from "./charts.mjs";
import { fmt, runs } from "./models.mjs";

export const MINE = "#f6f5f1";
export const OTHERS = ["#dfc38d", "#bdbdbd", "#b0703a"];
const DASHES = ["9 5", "3 4", "14 4 3 4"];

/** lines: [{ title, points: [{h, v}], mine }]; at most one mine and three others. */
export function drawCompare(target, legend, lines, span) {
  const { W, H, L, R, T, B } = chartDimensions(target.clientWidth);
  let other = 0;
  const drawn = lines
    .map((l) => {
      const i = l.mine ? -1 : other++;
      return {
        ...l,
        color: l.mine ? MINE : OTHERS[i],
        dash: l.mine ? "" : DASHES[i],
        points: l.points.filter((p) => p.h <= span),
      };
    })
    .filter((l) => l.points.length);
  const top =
    Math.max(1, ...drawn.flatMap((l) => l.points.map((p) => p.v))) * 1.06;
  const x = (h) => L + ((span - h) / span) * (W - L - R),
    y = (v) => T + (1 - v / top) * (H - T - B);
  const nice = [1, 2, 5]
    .flatMap((n) => [10, 100, 1000].map((e) => n * e))
    .sort((a, b) => a - b)
    .find((n) => top / n <= 5.5) || 5000;
  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Ledige plasser etter hvor lenge det var til avspark">`;
  for (let v = 0; v <= top; v += nice)
    svg += `<line x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="${v ? "#2e2e2e" : "#8a8a8a"}"/><text x="${L - 8}" y="${(y(v) + 5).toFixed(1)}" text-anchor="end" fill="#cfcfcf" font-size="14">${fmt(v)}</text>`;
  const days = span > 96,
    unit = days ? 24 : 1,
    ticks = W < 520 ? 3 : 6;
  const step =
    [1, 2, 3, 6, 7, 12, 14, 21, 28].find((n) => span / unit / n <= ticks) || 28;
  for (let n = 0; n * unit <= span; n += step) {
    const h = n * unit;
    svg += `<text x="${x(h).toFixed(1)}" y="${H - 12}" text-anchor="${n ? "middle" : "end"}" fill="#cfcfcf" font-size="14">${n ? n + (days ? (W < 520 ? " d" : " dager før") : " t før") : "Avspark"}</text>`;
  }
  // Unmeasured periods stay open; the longest planned interval is an hour here.
  for (const l of drawn) {
    const path = runs(l.points.map((p) => -p.h * 3_600_000))
      .map(([from, to]) =>
        l.points
          .slice(from, to)
          .map((p, i) => (i ? "L" : "M") + x(p.h).toFixed(1) + " " + y(p.v).toFixed(1))
          .join(""),
      )
      .join("");
    const end = l.points.at(-1);
    svg += `<path d="${path}" fill="none" stroke="${l.color}" stroke-width="${l.mine ? 3 : 2}" stroke-linejoin="round" stroke-dasharray="${l.dash}"/><circle cx="${x(Math.max(0, end.h)).toFixed(1)}" cy="${y(end.v).toFixed(1)}" r="4" fill="${l.color}"/>`;
  }
  target.innerHTML = svg + "</svg>";
  legend.replaceChildren(
    ...drawn.map((l) => {
      const item = document.createElement("li");
      item.innerHTML = `<svg width="28" height="8" aria-hidden="true"><path d="M0 4h28" stroke="${l.color}" stroke-width="3" stroke-dasharray="${l.dash}"/></svg>`;
      item.append(l.title);
      return item;
    }),
  );
}
/** Hours to show: the longest curve, at most 40 days. */
export const compareSpan = (lines) =>
  Math.min(960, Math.max(24, ...lines.map((l) => l.points[0]?.h || 0)));
