// The picture people share: the headline number and the map it comes from.
import { fieldState, fieldTiles } from "./stadium-map.mjs";

const FILL = {
  ample: "#f6f5f1",
  some: "#dfc38d",
  few: "#a5854a",
  critical: "#5e4a28",
  none: "#000",
};
export function shareImage({ title, when, value, caption, lines, venue, rows, locked, host }) {
  const S = 1080,
    canvas = document.createElement("canvas");
  canvas.width = canvas.height = S;
  const g = canvas.getContext("2d");
  const text = (t, x, y, weight, size, color = "#fff", family = "Barlow Condensed") => {
    g.fillStyle = color;
    g.font = `${weight} ${size}px "${family}", Arial, sans-serif`;
    g.fillText(t, x, y, S - 2 * 64);
  };
  g.fillStyle = "#000";
  g.fillRect(0, 0, S, S);
  text(title, 64, 122, 700, 68);
  text(when, 64, 168, 500, 30, "#cfcfcf", "Barlow");
  text(value, 64, 358, 700, 200);
  text(caption, 64, 410, 500, 34, "#fff", "Barlow");
  text(lines.join(". "), 64, 456, 500, 30, "#cfcfcf", "Barlow");

  const top = 500,
    height = 500;
  g.fillStyle = "#141414";
  g.fillRect(0, top, S, height);
  const tiles = fieldTiles(venue),
    right = Math.max(...tiles.map((t) => t.x + t.w)),
    low = Math.max(...tiles.map((t) => t.y + t.h)),
    left = Math.min(...tiles.map((t) => t.x)),
    high = Math.min(...tiles.map((t) => t.y));
  const scale = Math.min((S - 128) / (right - left), (height - 48) / (low - high)),
    ox = (S - (right - left) * scale) / 2 - left * scale,
    oy = top + (height - (low - high) * scale) / 2 - high * scale;
  const byCode = new Map(rows.map((r) => [r.section_code, r]));
  for (const t of tiles) {
    const state = fieldState(byCode.get(t.code), locked.includes(t.code)),
      box = [ox + t.x * scale, oy + t.y * scale, t.w * scale, t.h * scale];
    if (FILL[state]) {
      g.fillStyle = FILL[state];
      g.fillRect(...box);
    }
    if (!FILL[state] || state === "none") {
      g.strokeStyle = "#8f8f8f";
      g.lineWidth = 1.5;
      g.strokeRect(...box);
    }
  }
  text(
    "Ledige sitteplasser i billettkartet, ikke solgte billetter",
    64,
    1046,
    500,
    24,
    "#bdbdbd",
    "Barlow",
  );
  g.textAlign = "right";
  text(host, S - 64, 1046, 500, 24, "#fff", "Barlow");
  g.textAlign = "left";
  return canvas;
}
