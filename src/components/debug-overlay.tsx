"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

type DebugEvent = { id: number; t: number; outcome: string; endpoint?: string; status?: number; ms?: number; waited?: number; retry?: boolean };
type Snapshot = { now: number; startedAt: number; totals: Record<string, number>; events: DebugEvent[] };

const endpoints = ["search", "counts", "listing"] as const;
const endpointLabels = { search: "Search", counts: "Facets/counts", listing: "Listing detail" };
const outcomeLabels: Record<string, string> = { upstream: "Marketcheck", cache: "cache hit", dedupe: "dedupe hit", postcode: "Postcodes.io", "postcode-cache": "postcode cache" };

function tally(events: DebugEvent[]) {
  const t: Record<string, number> = {};
  for (const e of events) {
    t[e.outcome] = (t[e.outcome] ?? 0) + 1;
    if (e.endpoint) t[`${e.outcome}:${e.endpoint}`] = (t[`${e.outcome}:${e.endpoint}`] ?? 0) + 1;
    if (e.status === 429) t["429"] = (t["429"] ?? 0) + 1;
    if (e.retry) t.retries = (t.retries ?? 0) + 1;
    if (e.waited) t.rateWaits = (t.rateWaits ?? 0) + 1;
  }
  return t;
}
function readStorage(storage: "localStorage" | "sessionStorage", key: string) {
  try { return window[storage].getItem(key); } catch { return null; }
}
function writeStorage(storage: "localStorage" | "sessionStorage", key: string, value: string) {
  try { window[storage].setItem(key, value); } catch {}
}

function DebugOverlay() {
  const pathname = usePathname(), search = useSearchParams().toString();
  const [open, setOpen] = useState(true);
  const [data, setData] = useState<{ totals: Record<string, number>; events: DebugEvent[]; offset: number }>({ totals: {}, events: [], offset: 0 });
  const [failed, setFailed] = useState(false);
  const [starts, setStarts] = useState({ view: 0, session: 0 });
  const lastId = useRef(0), startedAt = useRef(0), interaction = useRef<number | null>(null), firstView = useRef(true);
  useEffect(() => {
    const saved = readStorage("localStorage", "motorlane-debug-open");
    const sessionStart = Number(readStorage("sessionStorage", "motorlane-debug-session")) || Math.round(performance.timeOrigin);
    writeStorage("sessionStorage", "motorlane-debug-session", String(sessionStart));
    const mark = () => { interaction.current = Date.now(); };
    const events = ["pointerdown", "keydown", "submit", "change", "popstate"] as const;
    for (const name of events) window.addEventListener(name, mark, true);
    queueMicrotask(() => { setOpen(saved !== "closed"); setStarts(s => ({ ...s, session: sessionStart })); });
    return () => { for (const name of events) window.removeEventListener(name, mark, true); };
  }, []);
  useEffect(() => {
    // A full load counts from browser navigation start; client navigations count from the triggering interaction.
    const start = firstView.current ? Math.round(performance.timeOrigin) : interaction.current ?? Date.now();
    firstView.current = false;
    queueMicrotask(() => setStarts(s => ({ ...s, view: start })));
  }, [pathname, search]);
  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const response = await fetch(`/api/debug?since=${lastId.current}`, { cache: "no-store" });
        if (!response.ok) throw new Error();
        const snap: Snapshot = await response.json();
        if (!active) return;
        const reset = startedAt.current !== snap.startedAt;
        startedAt.current = snap.startedAt;
        if (snap.events.length) lastId.current = snap.events[snap.events.length - 1].id;
        setData(old => ({ totals: snap.totals, offset: snap.now - Date.now(), events: [...reset ? [] : old.events, ...snap.events].slice(-2000) }));
        setFailed(false);
      } catch { if (active) setFailed(true); }
    };
    void poll();
    const timer = setInterval(poll, 1500);
    return () => { active = false; clearInterval(timer); };
  }, []);
  const since = (start: number) => tally(data.events.filter(e => e.t >= start + data.offset));
  const view = since(starts.view), session = since(starts.session), all = data.totals;
  const toggle = () => { setOpen(!open); writeStorage("localStorage", "motorlane-debug-open", open ? "closed" : "open"); };
  if (!open) return <button type="button" className="debug-pill" onClick={toggle} aria-expanded="false" aria-controls="debug-overlay">⚙ MC calls: {all.upstream ?? 0} · view {view.upstream ?? 0}</button>;
  const row = (label: string, key: string) => <tr key={key}><th scope="row">{label}</th><td>{view[key] ?? 0}</td><td>{session[key] ?? 0}</td><td>{all[key] ?? 0}</td></tr>;
  return <section id="debug-overlay" className="debug-overlay" aria-label="Marketcheck debug overlay">
    <div className="debug-head"><strong>Marketcheck calls</strong><button type="button" onClick={toggle} aria-expanded="true" aria-label="Collapse debug overlay">▾</button></div>
    <div className="debug-big"><span>{all.upstream ?? 0}</span> upstream since server start</div>
    {failed && <p className="debug-warn">Debug endpoint unavailable.</p>}
    <table><thead><tr><th /><th scope="col">View</th><th scope="col">Tab</th><th scope="col">Server</th></tr></thead><tbody>
      {row("Upstream calls", "upstream")}
      {endpoints.map(e => row(`· ${endpointLabels[e]}`, `upstream:${e}`))}
      {row("Retries", "retries")}
      {row("429 responses", "429")}
      {row("Rate-limit waits", "rateWaits")}
      {row("Cache hits", "cache")}
      {row("Dedupe hits", "dedupe")}
      {row("Postcodes.io calls", "postcode")}
      {row("Postcode cache hits", "postcode-cache")}
    </tbody></table>
    <p className="debug-sub">Recent</p>
    <ol className="debug-recent">{data.events.slice(-6).reverse().map(e => <li key={e.id}>
      <time>{new Date(e.t - data.offset).toLocaleTimeString("en-GB")}</time> {outcomeLabels[e.outcome] ?? e.outcome}{e.endpoint ? ` · ${e.endpoint}` : ""}{e.status !== undefined ? ` · ${e.status || "network error"}` : ""}{e.ms !== undefined ? ` · ${e.ms}ms` : ""}{e.retry ? " · retry" : ""}{e.waited ? ` · waited ${e.waited}ms` : ""}
    </li>)}{!data.events.length && <li>No calls yet.</li>}</ol>
    <p className="debug-note">In-memory, per server process; shared by every visitor.</p>
  </section>;
}
export default DebugOverlay;
