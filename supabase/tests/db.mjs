import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
export const proposal = (name) => read("../../docs/2027/sql/forslag/" + name);
/** A fresh database with the production structure and the given proposals. */
export async function database(...proposals) {
  const db = new PGlite();
  await db.exec(read("./schema.sql"));
  for (const p of proposals) await db.exec(proposal(p));
  const as = async (role, sql, params) => {
    await db.exec("set role " + role);
    try {
      return (await db.query(sql, params)).rows;
    } finally {
      await db.exec("reset role");
    }
  };
  const rpc = async (name, args = []) =>
    (
      await as(
        "service_role",
        `select ${name}(${args.map((_, i) => "$" + (i + 1)).join(",")}) as r`,
        args,
      )
    )[0].r;
  const one = async (sql, params) => (await db.query(sql, params)).rows[0];
  return { db, as, rpc, one };
}
export const lerkendal = async (one, free = 10) => {
  const { r } = await one(
    "select json_agg(json_build_object('section',section_code,'free',least($1::int,capacity),'capacity',capacity)) r from ministaut_sections",
    [free],
  );
  return r;
};
