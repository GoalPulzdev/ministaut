"use strict";
const assert = require("node:assert/strict");
const { loadAllScans, limited } = require("./assets/paging.mjs");
// En liten kopi av hvordan databasen svarer på filter, sortering og grense.
function source(rows) {
  const calls = [];
  const load = async (path) => {
    calls.push(path);
    const q = new URLSearchParams(path.split("?")[1]);
    let out = rows
      .slice()
      .sort(
        (a, b) =>
          b.observed_at.localeCompare(a.observed_at) || b.id.localeCompare(a.id),
      );
    const or = q.get("or");
    if (or) {
      const [, at, id] = or.match(
        /^\(observed_at\.lt\."([^"]+)",and\(observed_at\.eq\."[^"]+",id\.lt\.([^)]+)\)\)$/,
      );
      out = out.filter(
        (r) => r.observed_at < at || (r.observed_at === at && r.id < id),
      );
    }
    return out.slice(0, Math.min(Number(q.get("limit")), 1000));
  };
  return { load, calls };
}
const make = (n) =>
  Array.from({ length: n }, (_, i) => ({
    id: String(i).padStart(6, "0"),
    // To og to målinger deler tidspunkt, også over en sidegrense.
    observed_at: new Date(Date.UTC(2026, 10, 1) + (i >> 1) * 3600000).toISOString(),
    available_seated: i,
  }));
(async () => {
  for (const n of [0, 1, 999, 1000, 1001, 2401]) {
    const s = source(make(n));
    const got = await loadAllScans(s.load, "t?select=id,observed_at,available_seated");
    assert.equal(got.length, n, n + " målinger skal gi " + n);
    assert.equal(new Set(got.map((r) => r.id)).size, n, "ingen doble");
    if (n) assert.equal(got.at(-1).available_seated, n - 1, "nyeste sist");
    assert.equal(s.calls.length, Math.floor(n / 1000) + 1);
  }
  // Aldri mer enn grensen samtidig, og rekkefølgen beholdes.
  let active = 0,
    peak = 0;
  const jobs = Array.from({ length: 12 }, (_, i) => async () => {
    peak = Math.max(peak, ++active);
    await new Promise((r) => setTimeout(r, 2));
    active--;
    return i;
  });
  assert.deepEqual(await limited(jobs, 4), [...Array(12).keys()]);
  assert.equal(peak, 4);
  await assert.rejects(limited([async () => { throw new Error("nett"); }], 4), /nett/);
  console.log("PASS: full history in stable pages, bounded parallel reads");
})();
