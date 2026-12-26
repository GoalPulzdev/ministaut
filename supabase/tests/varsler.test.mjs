import test from "node:test";
import assert from "node:assert/strict";
import { database, proposal } from "./db.mjs";
import { deliver } from "../functions/ministaut-push-notify/deliver.ts";
const SITE = "https://matchscore.no/ministaut/";
async function setup({ kickoff = "now()+interval '3 days'" } = {}) {
  const x = await database("0003_varselko.sql");
  const { id } = await x.one(
    `insert into ministaut_matches(event_key,title,kickoff_at) values('testkamp0001','Rosenborg – Test',${kickoff}) returning id`,
  );
  let n = 0;
  // Målingene er ferske og kommer i rekkefølge, om ikke testen ber om noe annet.
  const scan = async (available, pa = 100, locked = [], hoursOld = 0) => {
    n++;
    const s = await x.one(
      `insert into ministaut_scans(match_id,source_run_id,observed_at,available_seated,counted_sections,locked_fields)
       values($1,$2,now()-interval '1 hour'+$3*interval '1 minute'-$6*interval '1 hour',$4,60-coalesce(array_length($5::text[],1),0),$5) returning id`,
      [id, "run_" + String(n).padStart(5, "0"), n, available, locked, hoursOld],
    );
    await x.db.query("insert into ministaut_section_measurements values($1,'PA',$2,998)", [s.id, pa]);
  };
  const subscribe = async (kind, code = "", threshold = null, browser = "a") =>
    (
      await x.one(
        `insert into ministaut_push_subscriptions(endpoint,p256dh,auth,match_id,venue_id,kind,section_code,threshold)
         values($1,'p','a',$2,'lerkendal',$3,$4,$5) returning id`,
        ["https://push.eksempel.invalid/" + browser, id, kind, code, threshold],
      )
    ).id;
  // Leverandøren er simulert: ingen varsler forlater testen.
  const sent = [];
  let answer = () => 201;
  const run = () =>
    deliver({
      rpc: async (name, args) => {
        const keys = Object.keys(args);
        return (
          await x.as(
            "service_role",
            `select * from ${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(",")})`,
            Object.values(args),
          )
        );
      },
      send: async (to, payload, ttl) => {
        const status = await answer(to, payload);
        if (status >= 200 && status < 300) sent.push({ to: to.endpoint.at(-1), ...payload, ttl });
        return status;
      },
      site: SITE,
    });
  const due = () => x.db.exec("update ministaut_push_outbox set next_attempt_at=now()-interval '1 second'");
  return { ...x, id, scan, subscribe, sent, run, due, reply: (f) => (answer = f) };
}
const subs = (x) => x.one("select count(*)::int n from ministaut_push_subscriptions").then((r) => r.n);

test("nye billetter gir ett varsel med riktig tekst og lenke", async () => {
  const x = await setup();
  await x.subscribe("release");
  await x.scan(1000);
  await x.scan(2250);
  await x.run();
  await x.run();
  assert.equal(x.sent.length, 1);
  const { title, body, url, ttl } = x.sent[0];
  assert.equal(title, "Flere ledige: Rosenborg – Test");
  assert.equal(body, "1 250 flere ledige sitteplasser enn ved forrige måling. Nå 2 250 ledige.");
  assert.equal(url, SITE + "?kamp=testkamp0001");
  assert.ok(ttl > 0 && ttl <= 3 * 3600);
});
test("leverandøren feiler først: varselet kommer ved neste forsøk", async () => {
  const x = await setup();
  await x.subscribe("section", "PA", 25);
  await x.scan(1000, 100);
  await x.run();
  await x.scan(990, 20);
  x.reply(() => 503);
  await x.run();
  assert.equal(x.sent.length, 0);
  assert.equal(await subs(x), 1, "varselet er ikke slettet");
  x.reply(() => 201);
  await x.run();
  assert.equal(x.sent.length, 0, "venter før nytt forsøk");
  await x.due();
  await x.run();
  assert.equal(x.sent[0].title, "Felt PA: 20 ledige igjen");
  assert.equal(await subs(x), 0, "engangsvarselet er brukt opp");
});
test("nettverksfeil teller som et mislykket forsøk", async () => {
  const x = await setup();
  await x.subscribe("release");
  await x.scan(1000);
  await x.scan(1100);
  x.reply(() => { throw new Error("nett nede"); });
  await x.run();
  x.reply(() => 201);
  await x.due();
  await x.run();
  assert.equal(x.sent.length, 1);
});
test("en utløpt nettleser fjernes uten å stoppe de andre", async () => {
  const x = await setup();
  await x.subscribe("release", "", null, "a");
  await x.subscribe("section", "PA", 25, "a");
  await x.subscribe("release", "", null, "b");
  await x.scan(1000);
  await x.scan(1100);
  x.reply((to) => (to.endpoint.endsWith("a") ? 410 : 201));
  await x.run();
  assert.deepEqual(x.sent.map((s) => s.to), ["b"]);
  assert.equal(await subs(x), 1);
});
test("krasj mellom planlegging og sending mister ingenting", async () => {
  const x = await setup();
  await x.subscribe("release");
  await x.scan(1000);
  await x.scan(1100);
  await x.rpc("ministaut_push_plan", [SITE]);
  await x.scan(1101);
  await x.run();
  assert.equal(x.sent.length, 1);
});
test("to kjøringer samtidig henter ikke samme varsel", async () => {
  const x = await setup();
  await x.subscribe("release");
  await x.scan(1000);
  await x.scan(1100);
  await x.rpc("ministaut_push_plan", [SITE]);
  const claim = () => x.as("service_role", "select * from ministaut_push_claim(50)");
  assert.equal((await claim()).length, 1);
  assert.equal((await claim()).length, 0);
});
test("arrangement uten avspark beholder varslene", async () => {
  const x = await setup({ kickoff: "null" });
  await x.subscribe("release");
  await x.scan(1000);
  await x.scan(1100);
  await x.run();
  assert.equal(x.sent.length, 1);
  assert.equal(await subs(x), 1);
});
test("en gammel måling varsler ikke, men neste ferske gjør det", async () => {
  const x = await setup();
  await x.subscribe("release");
  await x.subscribe("section", "PA", 25);
  await x.scan(1000, 100, [], 30);
  await x.run();
  await x.scan(1100, 20, [], 20);
  await x.run();
  assert.equal(x.sent.length, 0);
  await x.scan(1100, 20);
  await x.run();
  assert.equal(x.sent.length, 2);
});
test("første kjøring på gamle målinger setter bare utgangspunktet", async () => {
  const x = await setup();
  await x.subscribe("release");
  await x.scan(1000, 100, [], 30);
  await x.scan(1100, 100, [], 30);
  await x.run();
  assert.equal(x.sent.length, 0);
  await x.scan(1150);
  await x.run();
  assert.equal(x.sent[0].body, "50 flere ledige sitteplasser enn ved forrige måling. Nå 1 150 ledige.");
});
test("skjult kamp varsler ikke, men beholder abonnementet", async () => {
  const x = await setup();
  await x.subscribe("release");
  await x.scan(1000);
  await x.scan(1100);
  await x.db.exec("update ministaut_matches set is_published=false");
  await x.run();
  assert.equal(x.sent.length, 0);
  assert.equal(await subs(x), 1);
});
test("ventende varsel stopper når kampen er spilt eller skjult", async () => {
  const x = await setup();
  await x.subscribe("release");
  await x.scan(1000);
  await x.scan(1100);
  await x.rpc("ministaut_push_plan", [SITE]);
  await x.db.exec("update ministaut_matches set is_published=false");
  await x.run();
  assert.equal(x.sent.length, 0);
});
test("spilt kamp rydder varslene", async () => {
  const x = await setup({ kickoff: "now()-interval '1 minute'" });
  await x.subscribe("release");
  await x.scan(1000);
  await x.scan(1100);
  await x.run();
  assert.equal(x.sent.length, 0);
  assert.equal(await subs(x), 0);
});
test("låste felt som endres er ikke nye billetter, og små hopp varsles ikke", async () => {
  const x = await setup();
  await x.subscribe("release");
  await x.scan(1000);
  await x.run();
  await x.scan(1300, 100, ["TB"]);
  await x.run();
  await x.scan(1319, 100, ["TB"]);
  await x.run();
  assert.equal(x.sent.length, 0);
});
test("høyst ett varsel om nye billetter per to timer", async () => {
  const x = await setup();
  await x.subscribe("release");
  await x.scan(1000);
  await x.scan(1100);
  await x.run();
  await x.scan(1200);
  await x.run();
  assert.equal(x.sent.length, 1);
  await x.db.exec("update ministaut_push_subscriptions set last_notified_at=now()-interval '3 hours'");
  await x.scan(1300);
  await x.run();
  assert.equal(x.sent.length, 2);
});
test("et varsel som aldri kommer fram gir seg til slutt", async () => {
  const x = await setup();
  await x.subscribe("release");
  await x.scan(1000);
  await x.scan(1100);
  x.reply(() => 503);
  for (let i = 0; i < 12; i++) {
    await x.run();
    await x.due();
  }
  const row = await x.one("select status,attempts,last_status from ministaut_push_outbox");
  assert.deepEqual(row, { status: "failed", attempts: 8, last_status: 503 });
});
test("nettleseren når verken kø eller funksjoner, og alt kan tas tilbake", async () => {
  const x = await setup();
  for (const role of ["anon", "authenticated"]) {
    await assert.rejects(x.as(role, "select * from ministaut_push_outbox"), /permission denied/);
    await assert.rejects(x.as(role, "select ministaut_push_plan('x')"), /permission denied/);
    await assert.rejects(x.as(role, "select ministaut_push_claim(1)"), /permission denied/);
    await assert.rejects(x.as(role, "select ministaut_push_result(1,201)"), /permission denied/);
  }
  await x.db.exec(proposal("0003_varselko_rollback.sql"));
  assert.equal((await x.one("select to_regclass('ministaut_push_outbox') t")).t, null);
  assert.equal(await subs(x), 0);
});
