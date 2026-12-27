"use strict";
const assert = require("node:assert/strict");
const e = require("./assets/events.mjs");
const m = require("./assets/models.mjs");

// Type: lagret verdi går foran tittelen.
assert.equal(e.isSeasonPass({ title: "Sesongkort Lerkendal 2027" }), true);
assert.equal(e.isSeasonPass({ title: "Rosenborg – Molde" }), false);
assert.equal(
  e.isSeasonPass({ title: "Sesongkort-kampen", event_type: "match" }),
  false,
);
assert.equal(
  e.isSeasonPass({ title: "Lerkendal 2027", event_type: "season_pass" }),
  true,
);
assert.equal(e.isSeasonPass(null), false);

// Intervall: 12 timer for sesongkort, 1 time for kamper, og lagret verdi først.
const hoursAgo = (h) => new Date(Date.now() - h * 3600000).toISOString();
const pass = { title: "Sesongkort Lerkendal 2027" },
  match = { title: "Rosenborg – Molde" };
const stale = (x, h) => m.overdue(hoursAgo(h), e.expectedInterval(x));
assert.equal(stale(match, 1.5), false);
assert.equal(stale(match, 1.7), true);
assert.equal(stale(pass, 13), false, "12 timer mellom målinger er normalt");
assert.equal(stale(pass, 19), true);
assert.equal(stale({ ...match, expected_interval_minutes: 120 }, 2.9), false);
assert.match(m.ageLabel(hoursAgo(13), 720), /^Sist oppdatert/);
assert.match(m.ageLabel(hoursAgo(13)), /^Venter på nye tall\. Sist oppdatert/);

// Felt: A–G og PRESSE er aldri til salg. RB er med bare når det viser ledighet.
const row = (section_code, free, capacity) => ({ section_code, free, capacity });
assert.equal(e.onSale(row("A", 0, 94)), false);
assert.equal(e.onSale(row("PRESSE", 0, 153)), false);
assert.equal(e.onSale(row("RB", 0, 530)), false);
assert.equal(e.onSale(row("RB", 216, 530)), true);
assert.equal(e.onSale(row("PA", 0, 998)), true, "utsolgt er ikke det samme");
assert.equal(e.onSale(row("VIP", 0, 71)), true);
assert.equal(
  e.seatsOnSale([row("A", 0, 94), row("RB", 0, 530), row("PA", 3, 998)]),
  998,
);
assert.equal(m.stadiumColor(row("A", 0, 94)), "off");
assert.equal(m.stadiumColor(row("PA", 0, 998)), "none");

// Felt TB ble stengt før KFUM og kan ikke si noe om hvor fort felt går.
assert.equal(e.comparableSection({ event_key: "6a9a7ec21559958721719e28" }, "TB"), false);
assert.equal(e.comparableSection({ event_key: "6a9a7ec21559958721719e28" }, "TA"), true);
assert.equal(e.comparableSection({ event_key: "x" }, "TB"), true);

// Rekorder og normaldøgn: bare vanlige kamper.
const day = (iso, from, to) => [
  { observed_at: iso, available_seated: from, locked_fields: [] },
  {
    observed_at: new Date(Date.parse(iso) + 24 * 3600000).toISOString(),
    available_seated: to,
    locked_fields: [],
  },
];
const kick = "2026-11-28T17:00:00Z";
const rec = m.seasonRecords([
  {
    match: { event_key: "6aba3ddccf4ae97aa75a048c", title: "Rosenborg – HamKam", kickoff_at: kick },
    title: "HamKam",
    scans: day("2026-10-27T00:00:00Z", 8191, 7021),
  },
  {
    match: { event_key: "x", title: "Sesongkort Lerkendal 2027", kickoff_at: null },
    title: "Sesongkort",
    scans: day("2026-11-10T00:00:00Z", 13154, 10000),
  },
  {
    match: { event_key: "6a9a7ec21559958721719e28", title: "Rosenborg – KFUM", kickoff_at: kick },
    title: "KFUM",
    scans: day("2026-11-29T12:00:00Z", 12330, 12014),
  },
  {
    match: { event_key: "6a9a7c2b15599587216e21f3", title: "Rosenborg – Start", kickoff_at: kick },
    title: "Start",
    scans: day("2026-11-01T12:00:00Z", 11000, 10700),
  },
]);
assert.equal(rec.bestDay.title, "Start");
assert.equal(rec.bestDay.sold, 300);
assert.equal(rec.moved.title, "Start");
assert.deepEqual(
  rec.drops.map((d) => [d.title, d.sold]),
  [
    ["KFUM", 29],
    ["Start", 300],
  ],
  "KFUM: 316 minus de 287 plassene i felt TB",
);
assert.equal(m.seasonRecords([]).bestDay, null);

// Grafen brytes der målinger mangler.
const t = (h) => Date.parse("2026-12-21T00:00:00Z") + h * 3600000;
assert.deepEqual(m.runs([t(0), t(1), t(2), t(50), t(51)], 60), [
  [0, 3],
  [3, 5],
]);
assert.deepEqual(m.runs([t(0), t(12), t(24)], 720), [[0, 3]]);
assert.deepEqual(m.runs([], 60), []);
// Forklaringen til leseren hører til samme regel som regnestykket.
assert.match(e.matchNote({ event_key: "6aba3ddccf4ae97aa75a048c" }), /gratisbilletter/);
assert.match(e.matchNote({ event_key: "6a9a7ec21559958721719e28" }), /287/);
assert.equal(e.matchNote({ event_key: "x" }), "");

// Svikter én arena, vises den andre som normalt, og sist kjente kamper beholdes.
const ok = (value) => ({ status: "fulfilled", value }),
  down = { status: "rejected", reason: new Error("nede") };
const men = [{ id: "1", venue_id: "lerkendal" }],
  women = [{ id: "2", venue_id: "koteng_arena" }];
assert.deepEqual(e.mergeVenues([ok(men), ok(women)], []), {
  matches: [...men, ...women],
  failed: [],
});
assert.deepEqual(e.mergeVenues([ok(men), down], women), {
  matches: [...men, ...women],
  failed: ["Koteng Arena"],
});
assert.deepEqual(e.mergeVenues([down, ok(women)], []), {
  matches: women,
  failed: ["Lerkendal"],
});
console.log("PASS: event type, interval, sections on sale, records and gaps");
