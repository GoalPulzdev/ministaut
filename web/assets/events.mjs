// Rules about events and sections. Stored values win; the fallbacks here apply until
// the data contract (docs/2027/01-dataaudit.md) is in the database.

/** A season pass is a long-running ticket product: no kickoff, never a match. */
export function isSeasonPass(match) {
  if (match?.event_type && match.event_type !== "unknown")
    return match.event_type === "season_pass";
  return String(match?.title || "")
    .toLocaleLowerCase("nb-NO")
    .includes("sesongkort");
}

/** Minutes between planned scans: hourly for matches, every 12 hours for season passes. */
export const expectedInterval = (match) =>
  match?.expected_interval_minutes || (isSeasonPass(match) ? 720 : 60);

const REFERENCE_RULES = {
  // HamKam: many seats were held back for free tickets.
  "6aba3ddccf4ae97aa75a048c": {
    usable: false,
    note: "Mot HamKam var mange plasser holdt av til gratisbilletter, så tallene kan ikke sammenlignes rett fram.",
  },
  // KFUM: section TB (287 seats) was closed between two scans. That was not sales.
  "6a9a7ec21559958721719e28": {
    closedAt: Date.parse("2026-11-30T10:30:00Z"),
    closedSeats: 287,
    closedSection: "TB",
    note: "Mot KFUM ble felt TB stengt 13 dager før avspark. De 287 plassene som falt bort da, regner vi ikke som salg.",
  },
};
/** The scans of an event that may be compared with ordinary matches. */
export function referenceScans(match, scans) {
  if (isSeasonPass(match)) return [];
  const rule = REFERENCE_RULES[match?.event_key];
  if (!rule) return scans;
  if (rule.usable === false) return [];
  return scans.map((s) =>
    Date.parse(s.observed_at) < rule.closedAt
      ? { ...s, available_seated: s.available_seated - rule.closedSeats }
      : s,
  );
}
/** False for a section that was closed during the event: its history is not demand. */
export const comparableSection = (match, code) =>
  REFERENCE_RULES[match?.event_key]?.closedSection !== code;

/** What the reader must know before comparing this match with others. */
export const matchNote = (match) =>
  REFERENCE_RULES[match?.event_key]?.note || "";

const NEVER_ON_SALE = new Set(["A", "B", "C", "D", "E", "F", "G", "PRESSE"]);
// RB can be the away section in popular matches: on sale only when it shows free seats.
const SOMETIMES_ON_SALE = new Set(["RB"]);
export const onSale = (row) =>
  !NEVER_ON_SALE.has(row.section_code) &&
  !(SOMETIMES_ON_SALE.has(row.section_code) && row.free === 0);
export const seatsOnSale = (rows) =>
  rows.filter(onSale).reduce((sum, r) => sum + r.capacity, 0);

const VENUES = [
  { id: "lerkendal", name: "Lerkendal" },
  { id: "koteng_arena", name: "Koteng Arena" },
];
/** One venue failing never hides the other; its last known matches are kept. */
export function mergeVenues(results, previous) {
  return {
    matches: VENUES.flatMap((venue, i) =>
      results[i].status === "fulfilled"
        ? results[i].value
        : previous.filter((m) => m.venue_id === venue.id),
    ),
    failed: VENUES.filter((_, i) => results[i].status !== "fulfilled").map(
      (venue) => venue.name,
    ),
  };
}
