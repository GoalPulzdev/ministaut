// Checks one Lerkendal scan before it is stored. No network or database here.
type Section = { section: string; free: number; capacity: number };
export type Result = { status: number; error: string } | { scan: Record<string, unknown> };
const deny = (error: string, status = 422): Result => ({ status, error });
// deno-lint-ignore no-explicit-any
export function checkScan(p: any, capacities: Map<string, number>, now = Date.now()): Result {
  if (!p || typeof p !== "object") return deny("Invalid JSON", 400);
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(p.event_key || "") || !/^\w{5,160}$/.test(p.source_run_id || "")) return deny("Invalid ID");
  if (p.quality_approved !== true || p.locked_fields_confirmed !== true || p.total_capacity !== 21423) return deny("Unapproved");
  const t = Date.parse(p.observed_at || "");
  if (!Number.isFinite(t) || t > now + 300000) return deny("Invalid time");
  const kickoff = p.kickoff_at ? Date.parse(p.kickoff_at) : null;
  if (Number.isNaN(kickoff)) return deny("Invalid kickoff");
  if (!Array.isArray(p.locked_fields) || !Array.isArray(p.sections) || p.locked_fields.length > 2) return deny("Invalid sections");
  const locked = new Set<string>(p.locked_fields), found = new Set<string>();
  if (locked.size !== p.locked_fields.length || p.locked_fields.some((s: string) => !capacities.has(s))) return deny("Invalid locked");
  let sum = 0;
  const sections: Section[] = [];
  for (const s of p.sections) {
    const capacity = capacities.get(s?.section);
    if (capacity === undefined || locked.has(s.section) || found.has(s.section) || s.capacity !== capacity || !Number.isInteger(s.free) || s.free < 0 || s.free > capacity) return deny("Invalid section");
    found.add(s.section);
    sum += s.free;
    sections.push({ section: s.section, free: s.free, capacity });
  }
  if (found.size + locked.size !== capacities.size || sum !== p.available_seated) return deny("Incomplete");
  return {
    scan: {
      event_key: p.event_key, source_run_id: p.source_run_id, observed_at: new Date(t).toISOString(),
      title: String(p.title || "Rosenborg – Kampstatus").slice(0, 120),
      kickoff_at: kickoff === null ? null : new Date(kickoff).toISOString(),
      available_seated: sum, locked_fields: p.locked_fields, sections,
    },
  };
}
