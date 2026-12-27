"use strict";
const assert = require("node:assert/strict");
const r = require("./assets/routes.mjs");
const t = require("./assets/timeline.mjs");
const m = require("./assets/stadium-map.mjs");

// Gamle lenker virker, og nye visninger har egne adresser.
const key = "6a9a7e3f3f93920b289b0675";
assert.deepEqual(r.readRoute(""), { page: "event", key: null });
assert.deepEqual(r.readRoute("?lag=rbk&kamp=" + key), { page: "event", key });
assert.deepEqual(r.readRoute("?kamp=" + key), { page: "event", key });
assert.deepEqual(r.readRoute("?side=historikk"), { page: "historikk", key: null });
assert.deepEqual(r.readRoute("?side=kamper&kamp=" + key), { page: "event", key });
assert.deepEqual(r.readRoute("?side=ukjent&kamp=<script>"), { page: "event", key: null });
assert.equal(r.routeHref({ page: "event", key }, "men"), "?lag=rbk&kamp=" + key);
assert.equal(r.routeHref({ page: "historikk", key: null }, "women"), "?lag=kvinner&side=historikk");
assert.equal(r.routeHref({ page: "event", key: null }, "men"), "?lag=rbk");
for (const page of ["kamper", "sesongkort", "historikk"])
  assert.equal(r.readRoute(r.routeHref({ page, key: null }, "men")).page, page);
assert.equal(r.activeNav({ page: "event", key: null }, false), "oversikt");
assert.equal(r.activeNav({ page: "event", key }, false), "kamper");
assert.equal(r.activeNav({ page: "event", key }, true), "sesongkort");
assert.equal(r.activeNav({ page: "historikk", key: null }, true), "historikk");

// Tidslinjen: nærmeste måling, og tastaturet flytter én måling eller ett døgn.
const h = 3600000,
  times = [0, 1, 2, 3, 24, 25, 48, 49].map((x) => x * h);
assert.equal(t.nearestIndex(times, 2.4 * h), 2);
assert.equal(t.nearestIndex(times, 14 * h), 4, "nærmest 24 t, ikke 3 t");
assert.equal(t.nearestIndex(times, -5), 0);
assert.equal(t.nearestIndex(times, 999 * h), 7);
assert.equal(t.nearestIndex([], 1), -1);
const go = (i, k) => t.keyStep(times, i, k);
assert.equal(go(3, "ArrowRight"), 4);
assert.equal(go(0, "ArrowLeft"), 0);
assert.equal(go(7, "ArrowRight"), 7);
assert.equal(go(1, "PageUp"), 5, "ett døgn fram");
assert.equal(go(7, "PageDown"), 5, "ett døgn tilbake");
assert.equal(go(3, "PageUp"), 5);
assert.equal(go(3, "PageDown"), 0);
assert.equal(go(4, "Home"), 0);
assert.equal(go(4, "End"), 7);
assert.equal(go(4, "a"), null);

// Aksen starter på null når fallet er stort, ellers vises utsnittet med tall.
const scan = (hours, v) => ({
  id: "s" + hours,
  observed_at: new Date(Date.UTC(2026, 9, 23) + hours * h).toISOString(),
  available_seated: v,
});
assert.equal(t.axis([6594, 0], 19015).lo, 0);
const zoom = t.axis([13154, 12822], 19015);
assert.ok(zoom.lo > 12000 && zoom.lo < 12822 && zoom.hi > 13154);
assert.ok(t.axis([600, 598], 601).hi <= 601);

// Datoen sier hvor lenge det var til avspark.
const kick = "2026-11-28T17:00:00Z";
assert.equal(t.momentLabel("2026-11-09T17:10:00Z", kick), "9. november, 19 dager før avspark");
assert.equal(t.momentLabel("2026-11-27T17:00:00Z", kick), "27. november, 24 timer før avspark");
assert.equal(t.momentLabel("2026-11-28T16:50:00Z", kick), "28. november, rett før avspark");
assert.equal(t.momentLabel("2026-12-25T04:36:00Z", null), "25. desember kl. 05.36");

// De små kartene følger fallet, ikke kalenderen.
const fall = Array.from({ length: 101 }, (_, i) => scan(i, 1000 - i * 10));
assert.deepEqual(t.filmScans(fall, 6).map((s) => s.available_seated), [1000, 800, 600, 400, 200, 0]);
assert.deepEqual(t.filmScans(fall.slice(0, 5), 6), [], "for lite endring");
assert.deepEqual(t.filmScans([], 6), []);
const jump = [scan(0, 1000), scan(1, 990), scan(2, 100), scan(3, 90)];
assert.deepEqual(t.filmScans(jump, 6).map((s) => s.available_seated), [1000, 100, 90], "aldri samme kart to ganger");

// Felt har ulike tilstander: ikke målt, ikke i salg og tomt er tre forskjellige ting.
const row = (section_code, free, capacity) => ({ section_code, free, capacity });
assert.equal(m.fieldState(undefined, false), "missing");
assert.equal(m.fieldState(row("PA", 0, 998), true), "locked");
assert.equal(m.fieldState(row("PA", 0, 998), false), "none");
assert.equal(m.fieldState(row("A", 0, 94), false), "off");
assert.equal(m.fieldText(row("PA", 26, 998), false), "26 ledige av 998");
assert.equal(m.fieldText(row("A", 0, 94), false), "ikke i vanlig salg");
assert.equal(m.fieldText(undefined, false), "ikke målt");
assert.equal(m.fieldText(undefined, true), "stengt");
assert.equal(m.fieldTiles("lerkendal").length, 60);
assert.equal(m.fieldTiles("koteng_arena").length, 6);
// Felthistorikken tynnes ut, men de siste to døgnene er med i sin helhet.
const { thinScans } = require("./assets/data.mjs");
const all = Array.from({ length: 241 }, (_, i) => scan(i, 1000 - i));
const thin = thinScans(all, Date.parse(all.at(-1).observed_at));
assert.equal(thin[0], all[0]);
assert.equal(thin.at(-1), all.at(-1));
assert.equal(thin.filter((s) => all.indexOf(s) >= 192).length, 49);
assert.equal(thin.filter((s) => all.indexOf(s) < 192).length, 64, "hver tredje time");
assert.equal(t.leadTime(27), "27 timer");
assert.equal(t.leadTime(35.2 * 24), "35 dager");
assert.equal(t.leadTime(1), "1 time");
console.log("PASS: routes, timeline, film selection and field states");

// Tallet bunnen av grafen starter på, står der linjen ikke er i veien.
assert.equal(t.floorSide([[14, 60], [600, 120]], 138, 640), "start");
assert.equal(t.floorSide([[14, 125], [600, 50]], 138, 640), "end");
