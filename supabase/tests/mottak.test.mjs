import test from "node:test";
import assert from "node:assert/strict";
import { checkScan } from "../functions/ministaut-ingest/payload.ts";
const caps = new Map(Array.from({ length: 60 }, (_, i) => ["F" + i, 100]));
const now = Date.parse("2027-04-01T12:00:00Z");
const scan = (extra = {}) => ({
  event_key: "testkamp0001", source_run_id: "run_00001", observed_at: "2027-04-01T11:59:00Z",
  title: "Rosenborg – Test", kickoff_at: null, total_capacity: 21423, available_seated: 600,
  quality_approved: true, locked_fields_confirmed: true, locked_fields: [],
  sections: [...caps.keys()].map((section) => ({ section, free: 10, capacity: 100 })),
  ...extra,
});
const error = (extra) => checkScan(scan(extra), caps, now).error;
test("en komplett måling slipper gjennom, også uten avspark", () => {
  const r = checkScan(scan(), caps, now);
  assert.equal(r.error, undefined);
  assert.equal(r.scan.available_seated, 600);
  assert.equal(r.scan.kickoff_at, null);
});
test("ukontrollerte, ufullstendige og umulige målinger avvises", () => {
  const s = scan().sections;
  assert.equal(checkScan(null, caps, now).status, 400);
  assert.equal(error({ quality_approved: false }), "Unapproved");
  assert.equal(error({ observed_at: "2027-04-01T13:00:00Z" }), "Invalid time");
  assert.equal(error({ kickoff_at: "i morgen" }), "Invalid kickoff");
  assert.equal(error({ sections: s.slice(1) }), "Incomplete");
  assert.equal(error({ available_seated: 601 }), "Incomplete");
  assert.equal(error({ sections: [...s.slice(1), s[1]] }), "Invalid section");
  assert.equal(error({ sections: [{ ...s[0], free: 101 }, ...s.slice(1)] }), "Invalid section");
  assert.equal(error({ sections: [null, ...s.slice(1)] }), "Invalid section");
  assert.equal(error({ locked_fields: ["F0", "F1", "F2"] }), "Invalid sections");
  assert.equal(error({ locked_fields: ["XX"] }), "Invalid locked");
});
