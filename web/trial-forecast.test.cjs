"use strict";
// Prøveprognosen: spenn fra lignende kamper, prøvd mot ekte målinger fra 2026.
const assert = require("node:assert/strict");
const f = require("./assets/models.mjs");

const KICKOFF = "2027-04-04T16:00:00Z";
const NOW = (h) => Date.parse(KICKOFF) - h * 3600000;
const scan = (h, seats) => ({
  observed_at: new Date(NOW(h)).toISOString(),
  available_seated: seats,
  locked_fields: [],
});
// Ledige sitteplasser per time før avspark. KFUM før 30.11 er uten felt TB (287 seter), som ble stengt den dagen.
const start = [
  { h: 336, v: 11985 },
  { h: 168, v: 11452 },
  { h: 96, v: 10715 },
  { h: 72, v: 10286 },
  { h: 24, v: 9489 },
  { h: 6, v: 9099 },
  { h: 0.16, v: 8459 },
];
const kfum = [
  { h: 336, v: 12100 },
  { h: 168, v: 11148 },
  { h: 96, v: 9800 },
  { h: 72, v: 9480 },
  { h: 24, v: 8837 },
  { h: 6, v: 8558 },
  { h: 0.16, v: 8245 },
];
const molde = [
  { h: 336, v: 386 },
  { h: 72, v: 1 },
  { h: 24, v: 1 },
  { h: 0.16, v: 0 },
];
const START = { title: "Start", points: start };
const KFUM = { title: "KFUM", points: kfum };
const MOLDE = { title: "Molde", points: molde };
const run = (h, seats, refs, now = NOW(h)) =>
  f.trialForecast([scan(h + 1, seats), scan(h, seats)], KICKOFF, refs, now);

// Fasit skal ligge i spennet når hver kamp anslås ut fra den andre.
for (const [mine, other, truth] of [
  [start, KFUM, 8459],
  [kfum, START, 8245],
])
  for (const { h, v } of mine.filter((p) => p.h > 1)) {
    const r = run(h, v, [other]);
    assert.equal(r.status, "projected");
    assert.ok(
      r.low <= truth && truth <= r.high,
      `${h} t: ${truth} utenfor ${r.low}–${r.high}`,
    );
    assert.ok(r.low <= r.center && r.center <= r.high);
  }

// Molde var nesten tom og sier ingenting om en vanlig kamp.
const usual = run(24, 9000, [START, KFUM, MOLDE]);
assert.deepEqual(
  usual.basis.map((b) => b.title),
  ["Start", "KFUM"],
);
assert.ok(usual.low > 7000, "en tom kamp skal ikke dra spennet mot null");

// Uten en lignende kamp gis det ikke noe tall.
assert.equal(run(24, 300, [START, KFUM]).status, "unavailable");
assert.equal(run(24, 9000, []).status, "unavailable");
assert.equal(run(24, 0, [START]).status, "unavailable");

// Aldri flere ledige enn nå, og hele hundre for store tall.
assert.ok(usual.high <= 9000);
assert.equal(usual.low % 100, 0);

// Gammel måling merkes etter 95 minutter og brukes ikke etter 12 timer. Ingen prognose etter avspark.
assert.equal(run(24, 9000, [START], NOW(24)).stale, false);
assert.equal(run(24, 9000, [START], NOW(20)).stale, true);
assert.equal(run(24, 9000, [START], NOW(11)).status, "unavailable");
assert.equal(run(24, 9000, [START], NOW(-1)).status, "unavailable");
assert.equal(
  f.trialForecast([scan(24, 9000)], null, [START], NOW(24)).status,
  "unavailable",
);
assert.equal(f.trialForecast([], KICKOFF, [START], NOW(24)).status, "unavailable");

// Hvilke målinger som kan brukes som referanse.
const at = (iso, seats) => ({ observed_at: iso, available_seated: seats });
assert.deepEqual(
  f.referenceScans({ event_key: "6aba3ddccf4ae97aa75a048c" }, [
    at("2026-10-27T10:00:00Z", 7584),
  ]),
  [],
  "HamKam hadde plasser holdt av til gratisbilletter",
);
assert.deepEqual(
  f
    .referenceScans({ event_key: "6a9a7ec21559958721719e28" }, [
      at("2026-11-30T10:00:05Z", 12330),
      at("2026-11-30T11:00:30Z", 12014),
    ])
    .map((s) => s.available_seated),
  [12043, 12014],
  "felt TB regnes ikke som salg da det ble stengt",
);
const plain = [at("2026-11-06T10:00:00Z", 9489)];
assert.deepEqual(
  f.referenceScans({ event_key: "6a9a7c2b15599587216e21f3" }, plain),
  plain,
);
console.log("PASS: trial range covers 2026 results, needs a similar match, never uses stale or reserved data");
