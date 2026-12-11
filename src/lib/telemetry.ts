import "server-only";

type Endpoint = "search" | "counts" | "listing";
type Outcome = "upstream" | "cache" | "dedupe" | "postcode" | "postcode-cache";
type DebugEvent = { id: number; t: number; outcome: Outcome; endpoint?: Endpoint; status?: number; ms?: number; waited?: number; retry?: boolean };
type Store = { startedAt: number; seq: number; events: DebugEvent[]; totals: Record<string, number> };

const holder = globalThis as typeof globalThis & { motorlaneDebug?: Store };
const store = holder.motorlaneDebug ??= { startedAt: Date.now(), seq: 0, events: [], totals: {} };

function debugEnabled() {
  return process.env.DEBUG_OVERLAY !== "false";
}
function add(key: string, amount = 1) {
  store.totals[key] = (store.totals[key] ?? 0) + amount;
}
function record(event: Omit<DebugEvent, "id" | "t">) {
  if (!debugEnabled()) return;
  store.events.push({ ...event, id: ++store.seq, t: Date.now() });
  if (store.events.length > 2000) store.events.splice(0, store.events.length - 2000);
  add(event.outcome);
  if (event.endpoint) add(`${event.outcome}:${event.endpoint}`);
  if (event.status === 429) add("429");
  if (event.retry) add("retries");
  if (event.waited) { add("rateWaits"); add("rateWaitMs", event.waited); }
}
function snapshot(since: number) {
  return { now: Date.now(), startedAt: store.startedAt, totals: store.totals, events: store.events.filter(e => e.id > since).slice(-500) };
}
export { debugEnabled, record, snapshot, type DebugEvent, type Endpoint };
