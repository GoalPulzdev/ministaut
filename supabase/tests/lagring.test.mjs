import test from "node:test";
import assert from "node:assert/strict";
import { database, lerkendal, proposal } from "./db.mjs";
const SQL = "0002_lagre_maaling.sql";
const sum = (s) => s.reduce((a, x) => a + x.free, 0);
async function payload(one, extra = {}) {
  const sections = await lerkendal(one);
  return {
    event_key: "testkamp0001",
    title: "Rosenborg – Test",
    kickoff_at: "2027-04-04T17:00:00+02:00",
    source_run_id: "run_00001",
    observed_at: "2027-04-01T10:00:00Z",
    available_seated: sum(sections),
    locked_fields: [],
    sections,
    ...extra,
  };
}
const counts = (one) =>
  one(`select (select count(*)::int from ministaut_matches) m,(select count(*)::int from ministaut_scans) s,
       (select count(*)::int from ministaut_section_measurements) f`);

test("lagrer kamp, måling og 60 felt i samme steg", async () => {
  const { rpc, one } = await database(SQL);
  const r = await rpc("ministaut_save_scan", [await payload(one)]);
  assert.equal(r.outcome, "saved");
  assert.deepEqual(await counts(one), { m: 1, s: 1, f: 60 });
});
test("feil i ett felt lagrer ingenting", async () => {
  const { rpc, one } = await database(SQL);
  const p = await payload(one);
  p.sections[59] = { ...p.sections[59], section: "FINNES-IKKE" };
  await assert.rejects(rpc("ministaut_save_scan", [p]));
  assert.deepEqual(await counts(one), { m: 0, s: 0, f: 0 });
});
test("manglende felt og feil sum avvises", async () => {
  const { rpc, one } = await database(SQL);
  const p = await payload(one);
  await assert.rejects(rpc("ministaut_save_scan", [{ ...p, sections: p.sections.slice(1) }]));
  await assert.rejects(rpc("ministaut_save_scan", [{ ...p, available_seated: p.available_seated + 1 }]));
  assert.deepEqual(await counts(one), { m: 0, s: 0, f: 0 });
});
test("samme måling sendt på nytt gir ingen doble", async () => {
  const { rpc, one } = await database(SQL);
  const p = await payload(one);
  const a = await rpc("ministaut_save_scan", [p]);
  const b = await rpc("ministaut_save_scan", [p]);
  assert.deepEqual([b.outcome, b.scan_id], ["duplicate", a.scan_id]);
  assert.deepEqual(await counts(one), { m: 1, s: 1, f: 60 });
});
test("samme id med andre tall overskriver aldri originalen", async () => {
  const { rpc, one } = await database(SQL);
  const p = await payload(one);
  await rpc("ministaut_save_scan", [p]);
  const other = p.sections.map((s) => ({ ...s, free: Math.min(5, s.capacity) }));
  const r = await rpc("ministaut_save_scan", [{ ...p, sections: other, available_seated: sum(other) }]);
  assert.equal(r.outcome, "conflict");
  // Samme sum, men fordelt på andre felt.
  const moved = p.sections.map((s) => ({ ...s }));
  moved[0].free--;
  moved.find((s) => s.free < s.capacity && s !== moved[0]).free++;
  assert.equal((await rpc("ministaut_save_scan", [{ ...p, sections: moved }])).outcome, "conflict");
  assert.equal((await one("select available_seated a from ministaut_scans")).a, p.available_seated);
});
test("en gammel halvlagret måling får feltene ved nytt forsøk", async () => {
  const { db, rpc, one } = await database(SQL);
  const p = await payload(one);
  await rpc("ministaut_save_scan", [p]);
  await db.exec("delete from ministaut_section_measurements");
  assert.equal((await rpc("ministaut_save_scan", [p])).outcome, "repaired");
  assert.deepEqual(await counts(one), { m: 1, s: 1, f: 60 });
});
test("låste felt og sesongkort uten avspark virker", async () => {
  const { rpc, one } = await database(SQL);
  const p = await payload(one, { kickoff_at: null });
  const sections = p.sections.filter((s) => s.section !== "TB");
  const r = await rpc("ministaut_save_scan", [
    { ...p, sections, locked_fields: ["TB"], available_seated: sum(sections) },
  ]);
  assert.equal(r.outcome, "saved");
  assert.deepEqual(await one("select locked_fields l,counted_sections c from ministaut_scans"), { l: ["TB"], c: 59 });
});
test("en kjent kamp beholder navn og avspark", async () => {
  const { rpc, one } = await database(SQL);
  const p = await payload(one);
  await rpc("ministaut_save_scan", [p]);
  await rpc("ministaut_save_scan", [{ ...p, source_run_id: "run_00002", title: "Feil navn", kickoff_at: null }]);
  const m = await one("select title,kickoff_at from ministaut_matches");
  assert.equal(m.title, "Rosenborg – Test");
  assert.ok(m.kickoff_at);
});
test("Koteng: lagres i ett steg, bare for publisert kamp", async () => {
  const { db, rpc, one } = await database(SQL);
  const { r: sections } = await one(
    "select json_agg(json_build_object('section',section_code,'free',7,'capacity',capacity)) r from ministaut_koteng_sections",
  );
  const p = {
    event_key: "kotengkamp01", source_run_id: "koteng.run-1", observed_at: "2027-04-01T10:00:00Z",
    available_seated: 42, ticket_category: "ukjent", sections,
  };
  assert.equal((await rpc("ministaut_save_koteng_scan", [p])).outcome, "unpublished");
  await db.exec("insert into ministaut_koteng_matches(event_key,title,is_published) values('kotengkamp01','RBK Kvinner – Test',true)");
  assert.equal((await rpc("ministaut_save_koteng_scan", [p])).outcome, "saved");
  assert.equal((await rpc("ministaut_save_koteng_scan", [p])).outcome, "duplicate");
  assert.equal((await rpc("ministaut_save_koteng_scan", [{ ...p, observed_at: "2027-04-01T11:00:00Z" }])).outcome, "conflict");
  await assert.rejects(rpc("ministaut_save_koteng_scan", [{ ...p, source_run_id: "koteng.run-2", sections: sections.slice(1) }]));
  assert.deepEqual(await one("select (select count(*)::int from ministaut_koteng_scans) s,(select count(*)::int from ministaut_koteng_section_measurements) f,(select reading_status r from ministaut_koteng_scans) r"), { s: 1, f: 6, r: "observed" });
});
test("nettleseren kan ikke kalle lagringen, og alt kan tas tilbake", async () => {
  const { db, as, one } = await database(SQL);
  for (const role of ["anon", "authenticated"])
    for (const f of ["ministaut_save_scan", "ministaut_save_koteng_scan"])
      await assert.rejects(as(role, `select ${f}('{}'::jsonb)`), /permission denied/);
  await db.exec(proposal("0002_lagre_maaling_rollback.sql"));
  assert.equal((await one("select count(*)::int n from pg_proc where proname like 'ministaut_save%'")).n, 0);
});
