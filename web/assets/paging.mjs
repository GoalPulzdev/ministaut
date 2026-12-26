// Complete reads from a source that returns at most 1000 rows per request.
const PAGE = 1000;

/** Every scan for one event, oldest first. The id breaks ties between equal times. */
export async function loadAllScans(load, base) {
  const rows = [];
  let after = "";
  for (;;) {
    const page = await load(
      base + "&order=observed_at.desc,id.desc&limit=" + PAGE + after,
    );
    rows.push(...page);
    if (page.length < PAGE) return rows.reverse();
    const last = page.at(-1),
      at = '"' + last.observed_at + '"';
    after =
      "&or=" +
      encodeURIComponent(
        "(observed_at.lt." +
          at +
          ",and(observed_at.eq." +
          at +
          ",id.lt." +
          last.id +
          "))",
      );
  }
}

/** Run jobs with a ceiling on parallel requests; results keep their order. */
export async function limited(jobs, max) {
  const results = new Array(jobs.length);
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const i = next++;
      results[i] = await jobs[i]();
    }
  };
  await Promise.all(Array.from({ length: Math.min(max, jobs.length) }, worker));
  return results;
}
