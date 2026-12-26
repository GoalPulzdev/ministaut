// Draws the two venues from verified schematic geometry. No data is read here.
import { onSale } from "./events.mjs";
import { sectionHeat, sectionName, stadiumColor } from "./models.mjs";
import { pitchBox, sectionTiles } from "./stadium-layout.mjs";

const KOTENG_TILES = [
  { code: "FELT-1", x: 20, y: 97, w: 71, h: 66 },
  { code: "FELT-2", x: 97, y: 97, w: 190, h: 66 },
  { code: "FELT-3", x: 293, y: 97, w: 190, h: 66 },
  { code: "FELT-4", x: 489, y: 97, w: 190, h: 66 },
  { code: "FELT-5", x: 685, y: 97, w: 95, h: 66 },
  { code: "VIP", x: 293, y: 24, w: 190, h: 66 },
];
const VENUES = {
  lerkendal: {
    view: [18, 20, 740, 684],
    mini: [40, 50, 700, 630],
    pitch: {
      x: pitchBox.x + 11,
      y: pitchBox.y + 11,
      w: pitchBox.w - 23,
      h: pitchBox.h - 22,
    },
    names: [
      ["Pepsi Max", 393, 42, 0],
      ["SpareBank 1", 393, 692, 0],
      ["Coop", 36, 358, -90],
      ["Adressa", 742, 378, 90],
    ],
    label: "Tribunekart for Lerkendal",
  },
  koteng_arena: {
    view: [8, 12, 784, 488],
    mini: [8, 12, 784, 488],
    pitch: { x: 20, y: 178, w: 760, h: 300 },
    names: [],
    label: "Tribunekart for Koteng Arena",
  },
};
export const fieldTiles = (venue) =>
  venue === "koteng_arena" ? KOTENG_TILES : sectionTiles();

/** not measured, closed, not on sale, empty, or how much of the field is free */
export const fieldState = (row, locked) => stadiumColor(row, locked);
export const fieldText = (row, locked) =>
  locked
    ? "stengt"
    : !row
      ? "ikke målt"
      : !onSale(row)
        ? "ikke i vanlig salg"
        : row.free + " ledige av " + row.capacity;

const el = (name, attrs, text) => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attrs))
    node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
};
const short = (code) =>
  code === "PRESSE" ? "Presse" : code.startsWith("FELT-") ? code.slice(5) : code;

/**
 * mode "free" or "change"; size "full", "compact" (codes only) or "mini" (no text).
 * Fields are buttons when onSelect is given.
 */
export function drawMap({
  venue,
  rows,
  locked = [],
  mode = "free",
  deltas = new Map(),
  size = "full",
  onSelect,
  label,
}) {
  const place = VENUES[venue],
    byCode = new Map(rows.map((r) => [r.section_code, r])),
    locks = new Set(locked),
    p = place.pitch,
    mini = size === "mini";
  const svg = el("svg", {
    viewBox: (mini ? place.mini : place.view).join(" "),
    class: "stadium-map stadium-map-" + size,
    role: onSelect ? "group" : "img",
    "aria-label": label || place.label,
  });
  const cx = p.x + p.w / 2,
    cy = p.y + p.h / 2;
  svg.append(el("rect", { x: p.x, y: p.y, width: p.w, height: p.h, class: "pitch" }));
  if (!mini) {
    const d = p.h * 0.23,
      w = p.w * 0.15;
    svg.append(
      el("path", {
        class: "pitch",
        d:
          `M${cx} ${p.y}v${p.h}M${p.x} ${cy - d}h${w}v${2 * d}h${-w}` +
          `M${p.x + p.w} ${cy - d}h${-w}v${2 * d}h${w}`,
      }),
      el("circle", { class: "pitch", cx, cy, r: p.h * 0.15 }),
    );
    for (const [name, x, y, turn] of place.names)
      svg.append(
        el(
          "text",
          { x, y, class: "stand-name", transform: `rotate(${turn} ${x} ${y})` },
          name,
        ),
      );
  }
  for (const { code, x, y, w, h } of fieldTiles(venue)) {
    const row = byCode.get(code),
      closed = locks.has(code),
      state = fieldState(row, closed);
    const heat =
      mode === "change" && row && onSale(row) && !closed
        ? sectionHeat(deltas.get(code)?.day)
        : null;
    const field = el("g", {
      class: "field",
      "data-code": code,
      "data-state": state,
      ...(mode === "change" ? { "data-change": heat || "off" } : {}),
    });
    field.append(el("rect", { x, y, width: w, height: h, rx: mini ? 0 : 3 }));
    if (!mini) {
      const middle = x + w / 2;
      const second =
        size === "full" && w >= 40 && h >= 40 && row && onSale(row) && !closed;
      const change = deltas.get(code)?.day;
      field.append(
        el(
          "text",
          {
            x: middle,
            y: y + h / 2 + (second ? -2 : size === "compact" ? 7 : 5),
            class: "field-code" + (w < 34 ? " narrow" : ""),
          },
          venue === "koteng_arena" && code !== "VIP"
            ? "Felt " + short(code)
            : short(code),
        ),
      );
      if (second)
        field.append(
          el(
            "text",
            { x: middle, y: y + h / 2 + 15, class: "field-free" },
            mode === "free"
              ? String(row.free)
              : change == null
                ? "–"
                : (change > 0 ? "+" : change < 0 ? "−" : "") + Math.abs(change),
          ),
        );
    }
    if (onSelect) {
      const text = sectionName(code) + ", " + fieldText(row, closed);
      field.setAttribute("role", "button");
      field.setAttribute("tabindex", "0");
      field.setAttribute("aria-pressed", "false");
      field.setAttribute("aria-label", text);
      field.append(el("title", {}, text));
      field.addEventListener("click", () => onSelect(code));
      field.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onSelect(code);
      });
    }
    svg.append(field);
  }
  return svg;
}
