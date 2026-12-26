// All reads from the public data source. Nothing here writes or touches the page.
import { comparableSection } from "./events.mjs";
import { categoryFor, HOUR, isPlayed, venueFor } from "./models.mjs";
import { limited, loadAllScans } from "./paging.mjs";
import { fieldTiles } from "./stadium-map.mjs";

export const DB = "https://khetbokxbcujwcurvviu.supabase.co";
export const KEY = "sb_publishable_0JuYQgbiXWfx103zy7j85Q_muDiicIL";

// Coalesce overlapping reads without caching or retrying live inventory.
const pendingReads = new Map();
export function load(path) {
  if (pendingReads.has(path)) return pendingReads.get(path);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  const request = fetch(DB + "/rest/v1/" + path, {
    headers: { apikey: KEY },
    cache: "no-store",
    signal: controller.signal,
  })
    .then((res) => {
      if (!res.ok) throw new Error("Datakilden svarte " + res.status);
      return res.json();
    })
    .finally(() => {
      clearTimeout(timer);
      pendingReads.delete(path);
    });
  pendingReads.set(path, request);
  return request;
}
function cached(cache, key, ttl, make) {
  const hit = cache.get(key);
  if (hit && (ttl === null || Date.now() - hit.at < ttl)) return hit.promise;
  const promise = make().catch((error) => {
    cache.delete(key);
    throw error;
  });
  cache.set(key, { at: Date.now(), promise });
  return promise;
}

/** Settled results per venue, so that one failing venue never hides the other. */
export const loadMatches = () =>
  Promise.allSettled([
    load(
      "ministaut_matches?select=id,event_key,title,kickoff_at&is_published=eq.true&order=kickoff_at.asc",
    ).then((rows) =>
      rows.map((m) => ({ ...m, team_category: "men", venue_id: "lerkendal" })),
    ),
    load(
      "ministaut_koteng_matches?select=id,event_key,title,kickoff_at,venue_id,team_category&is_published=eq.true&order=kickoff_at.asc",
    ),
  ]);

const tables = (match) =>
  categoryFor(match) === "women"
    ? {
        scans: "ministaut_koteng_scans",
        sections: "ministaut_koteng_section_measurements",
        status: "in.(observed,accepted)",
      }
    : {
        scans: "ministaut_scans",
        sections: "ministaut_section_measurements",
        status: "eq.accepted",
      };
const scanQuery = (match) =>
  tables(match).scans +
  "?select=id,observed_at,available_seated,locked_fields&reading_status=" +
  tables(match).status +
  "&match_id=eq." +
  encodeURIComponent(match.id);
/** The newest scans, newest first. */
export const latestScans = (match) =>
  load(scanQuery(match) + "&order=observed_at.desc,id.desc&limit=40");

const REF_TTL = 10 * 60000;
const scanCache = new Map(),
  historyCache = new Map(),
  sectionCache = new Map();
/** Full history, oldest first. A played match no longer changes. */
export const allScans = (match) =>
  cached(scanCache, match.id, isPlayed(match) ? null : REF_TTL, () =>
    loadAllScans(load, scanQuery(match)),
  );
/** Full history plus the newest scans, oldest first. */
export async function currentScans(match) {
  const [history, latest] = await Promise.all([
    allScans(match),
    latestScans(match),
  ]);
  const byId = new Map([...history, ...latest].map((s) => [s.id, s]));
  return [...byId.values()].sort(
    (a, b) => Date.parse(a.observed_at) - Date.parse(b.observed_at),
  );
}

/** Every field is measured or closed once, and the sum matches the scan. */
export function completeSections(rows, scan, venue) {
  const expected = new Set(fieldTiles(venue).map((t) => t.code)),
    seen = new Set(rows.map((r) => r.section_code)),
    locks = scan.locked_fields || [];
  return (
    seen.size === rows.length &&
    rows.length + locks.length === expected.size &&
    locks.every((code) => expected.has(code) && !seen.has(code)) &&
    rows.every(
      (r) =>
        expected.has(r.section_code) &&
        Number.isInteger(r.free) &&
        Number.isInteger(r.capacity) &&
        r.free >= 0 &&
        r.capacity > 0 &&
        r.free <= r.capacity,
    ) &&
    rows.reduce((sum, r) => sum + r.free, 0) === scan.available_seated
  );
}
/** The fields of one scan, or null when the scan is not complete. */
export const sectionsOf = (match, scan) =>
  cached(sectionCache, scan.id, null, async () => {
    const rows = await load(
      tables(match).sections +
        "?select=section_code,free,capacity&scan_id=eq." +
        encodeURIComponent(scan.id) +
        "&order=section_code.asc&limit=80",
    );
    return completeSections(rows, scan, venueFor(match)) ? rows : null;
  });
/** One scan every third hour, and every scan in the last two days before kickoff. */
export function thinScans(scans, kickoff) {
  let kept = -Infinity;
  return scans.filter((s) => {
    const t = Date.parse(s.observed_at);
    // Scans are planned hourly but drift by a few minutes.
    if (kickoff - t > 48 * HOUR && t - kept < 2.9 * HOUR) return false;
    kept = t;
    return true;
  });
}
/** Every field through the whole sales period: by far the heaviest read. */
export function sectionHistory(match, scans) {
  const t = tables(match),
    k = Date.parse(match.kickoff_at);
  return cached(historyCache, match.id, null, async () => {
    const ids = thinScans(
      scans.filter((s) => Date.parse(s.observed_at) <= k + 15 * 60000),
      k,
    )
      .map((s) => s.id);
    const when = new Map(
      scans.map((s) => [s.id, (k - Date.parse(s.observed_at)) / HOUR]),
    );
    const batches = [];
    for (let i = 0; i < ids.length; i += 15) batches.push(ids.slice(i, i + 15));
    const rows = (
      await limited(
        batches.map((b) => () =>
          load(
            t.sections +
              "?select=scan_id,section_code,free,capacity&scan_id=in.(" +
              b.join(",") +
              ")&limit=1000",
          ),
        ),
        4,
      )
    ).flat();
    const sections = new Map();
    for (const r of rows) {
      if (!comparableSection(match, r.section_code)) continue;
      if (!sections.has(r.section_code)) sections.set(r.section_code, []);
      sections
        .get(r.section_code)
        .push({ h: when.get(r.scan_id), free: r.free, capacity: r.capacity });
    }
    for (const series of sections.values()) series.sort((a, b) => b.h - a.h);
    return sections;
  });
}
let entranceRead = null;
/** Entrance per Lerkendal field. Optional: without it the page says so. */
export function entrances() {
  entranceRead ||= load("ministaut_sections?select=section_code,entrance&limit=80")
    .then((rows) => new Map(rows.map((r) => [r.section_code, r.entrance])))
    .catch(() => {
      entranceRead = null;
      return new Map();
    });
  return entranceRead;
}
