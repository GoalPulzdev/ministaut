// Plan, send and settle push alerts. The queue lives in the database
// (docs/2027/sql/forslag/0003_varselko.sql), so a failed send is tried again later.
export type Browser = { endpoint: string; p256dh: string; auth: string };
type Claimed = Browser & { id: number; payload: Record<string, string>; ttl: number };
type Deps = {
  rpc: (name: string, args: Record<string, unknown>) => Promise<unknown>;
  /** Resolves to the provider's HTTP status; throws on network errors. */
  send: (to: Browser, payload: Record<string, string>, ttl: number) => Promise<number>;
  site: string;
};
const BATCH = 50, MAX_BATCHES = 10;
export async function deliver({ rpc, send, site }: Deps) {
  await rpc("ministaut_push_plan", { p_site: site });
  let sent = 0, unsent = 0;
  for (let i = 0; i < MAX_BATCHES; i++) {
    const batch = await rpc("ministaut_push_claim", { p_limit: BATCH }) as Claimed[];
    await Promise.all(batch.map(async ({ id, payload, ttl, ...to }) => {
      const status = await send(to, payload, ttl).catch(() => 0);
      if (status >= 200 && status < 300) sent++; else unsent++;
      await rpc("ministaut_push_result", { p_id: id, p_status: status });
    }));
    if (batch.length < BATCH) break;
  }
  return { sent, unsent };
}
