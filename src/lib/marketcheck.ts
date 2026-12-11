import "server-only";
import { cache } from "react";
import { record, type Endpoint } from "./telemetry";
import { SearchError, sorts, resultWindow, safeUrl, query, categories, sections, defaultSections, priceSteps, mileageSteps, nationwideRadius, rangeEdges, type Field, type Filters, type Car, type Option, type FilterCounts, type Section } from "./search";

type Obj = Record<string, unknown>;
const object = (v: unknown): Obj => v !== null && typeof v === "object" && !Array.isArray(v) ? v as Obj : {};
const text = (v: unknown) => typeof v === "string" ? v.slice(0, 30000) : "";
const number = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined;
const scalar = (v: unknown) => typeof v === "number" ? String(v) : text(v);
// Route handlers and pages load separate module copies, so caches live on globalThis to be shared.
type Shared = { stored: Map<string, { until: number; value: Promise<unknown>; settled: boolean }>; places: Map<string, Promise<{ latitude: string; longitude: string }>>; gate: Promise<void> };
const shared = (globalThis as typeof globalThis & { motorlaneCache?: Shared }).motorlaneCache ??= { stored: new Map(), places: new Map(), gate: Promise.resolve() };
const stored = shared.stored, places = shared.places;
const day = 86400000;
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
async function slot() {
  const previous = shared.gate, started = Date.now();
  shared.gate = previous.then(() => wait(220));
  await previous;
  return Date.now() - started;
}
async function request(path: string, params: URLSearchParams, endpoint: Endpoint, ttl = 60000): Promise<unknown> {
  const key = process.env.MARKETCHECK_API_KEY;
  const base = process.env.MARKETCHECK_BASE_URL ?? "https://api.sandbox.marketcheck.com/v2";
  if (!key) throw new SearchError("Inventory is not configured. Add MARKETCHECK_API_KEY to .env.local.", 503);
  if (base !== "https://api.sandbox.marketcheck.com/v2") throw new SearchError("This demo requires the Marketcheck sandbox host.", 503);
  const cacheKey = `${path}?${params}`;
  const found = stored.get(cacheKey);
  if (found && found.until > Date.now()) {
    record({ outcome: found.settled ? "cache" : "dedupe", endpoint });
    return found.value;
  }
  const value = (async () => {
    let waited = 0;
    for (let attempt = 0; attempt < 2; attempt++) {
      waited += await slot();
      const url = new URL(base + path);
      url.search = params.toString();
      url.searchParams.set("api_key", key);
      url.searchParams.set("append_api_key", "false");
      let response: Response;
      const started = Date.now(), retry = attempt > 0;
      try { response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(12000), redirect: "error" }); }
      catch { record({ outcome: "upstream", endpoint, status: 0, ms: Date.now() - started, waited: waited > 20 ? waited : undefined, retry }); throw new SearchError("The inventory service could not be reached. Please try again.", 502); }
      record({ outcome: "upstream", endpoint, status: response.status, ms: Date.now() - started, waited: waited > 20 ? waited : undefined, retry });
      waited = 0;
      if (response.status === 429 && attempt === 0) {
        const header = response.headers.get("retry-after") ?? "1";
        const seconds = Number(header);
        const delay = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header) - Date.now();
        if (delay > 3000) throw new SearchError("The sandbox request limit has been reached. Please retry after the provider cooldown.", 429);
        const pause = Math.max(1000, Number.isFinite(delay) ? delay : 1000);
        await wait(pause);
        waited = pause;
        continue;
      }
      if (!response.ok) {
        if ([401, 403].includes(response.status)) throw new SearchError("The sandbox credential was rejected. Check the server configuration.", 503);
        if (response.status === 429) throw new SearchError("The sandbox request limit has been reached. Please wait a moment and retry.", 429);
        if (response.status === 404) throw new SearchError("This listing is no longer available in the sample inventory.", 404);
        if (response.status === 422 && path.startsWith("/listing/")) throw new SearchError("This listing is no longer available in the sample inventory.", 404);
        if (response.status === 422) throw new SearchError("The inventory service could not process these filters or page. Return to page one or broaden your search.", 422);
        throw new SearchError("The inventory service is temporarily unavailable. Please try again.", 502);
      }
      try { return await response.json(); } catch { throw new SearchError("The inventory service returned an unreadable response.", 502); }
    }
    throw new SearchError("The sandbox is busy. Please try again.", 429);
  })();
  if (stored.size >= 500) stored.delete(stored.keys().next().value!);
  const entry = { until: Date.now() + ttl, value, settled: false };
  stored.set(cacheKey, entry);
  value.then(() => { entry.settled = true; }, () => {});
  value.catch(() => stored.delete(cacheKey));
  return value;
}
function normalize(value: unknown): Car {
  const c = object(value), b = object(c.build), d = object(c.dealer), e = object(c.extra), media = object(c.media);
  if (!/^[a-zA-Z0-9_-]{1,160}$/.test(text(c.id))) throw new SearchError("The inventory service returned an invalid listing.", 502);
  const photos = Array.isArray(media.photo_links) ? media.photo_links.map(v => safeUrl(v)).filter(Boolean).slice(0, 40) : [];
  return { id: text(c.id), title: text(c.heading) || [b.make, b.model].map(text).filter(Boolean).join(" ") || "Vehicle details", make: text(b.make), model: text(b.model), variant: text(b.variant), year: number(b.year), price: number(c.price), miles: number(c.miles), fuel: text(b.fuel_type), transmission: text(b.transmission), body: text(b.body_type), colour: text(c.base_ext_color), doors: scalar(b.doors), seats: scalar(b.std_seating), engine: b.engine_size ? `${scalar(b.engine_size)} litres` : "", ulez: typeof c.is_ulez_compliant === "boolean" ? c.is_ulez_compliant : undefined, writeoff: /^[A-Z]$/.test(text(c.write_off_category)) ? `Category ${text(c.write_off_category)}` : text(c.write_off_category), photos, dealer: text(d.name), city: text(d.city), postcode: text(d.postal_code) || text(d.zip), phone: /^[+\d ()-]{6,30}$/.test(text(d.phone)) ? text(d.phone) : "", website: safeUrl(d.website, true), listingUrl: safeUrl(c.vdp_url), distance: number(c.dist), description: text(e.seller_comments) || text(e.description) || text(e.description_boilerplate), features: Array.isArray(e.features) ? [...new Set(e.features.map(text).filter(Boolean))].slice(0, 80) : [], expired: c.is_searchable === false || c.status === "expired" || c.inventory_status === "expired" };
}
const coordinates = (postcode: string) => {
  const found = places.get(postcode);
  if (found) { record({ outcome: "postcode-cache" }); return found; }
  const value = lookup(postcode);
  if (places.size >= 500) places.delete(places.keys().next().value!);
  places.set(postcode, value);
  value.catch(() => places.delete(postcode));
  return value;
};
async function lookup(postcode: string) {
  let r: Response;
  const started = Date.now();
  try { r = await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(postcode.replace(/\s/g, ""))}`, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(7000) }); }
  catch { record({ outcome: "postcode", status: 0, ms: Date.now() - started }); throw new SearchError("Postcode lookup is unavailable. Try UK-wide search or retry shortly.", 502); }
  record({ outcome: "postcode", status: r.status, ms: Date.now() - started });
  if (r.status === 404 || r.status === 400) throw new SearchError("This postcode could not be found. Check it and try again.");
  if (!r.ok) throw new SearchError("Postcode lookup is unavailable. Try again shortly.", 502);
  const data = object(await r.json()), result = object(data.result);
  if (typeof result.latitude !== "number" || typeof result.longitude !== "number") throw new SearchError("Postcode lookup returned an invalid location.", 502);
  return { latitude: String(result.latitude), longitude: String(result.longitude) };
}
async function parameters(f: Filters) {
  const p = new URLSearchParams();
  for (const k of ["make", "model", "variant", "fuel_type", "transmission", "body_type", "base_ext_color", "doors", "seating_capacity"] as const) if (f[k]) p.set(k, f[k]!);
  for (const [min, max, key] of [["minPrice", "maxPrice", "price_range"], ["minYear", "maxYear", "year_range"]] as const) if (f[min] || f[max]) p.set(key, `${f[min] ?? "*"}-${f[max] ?? "*"}`);
  if (f.maxMiles) p.set("miles_range", `0-${f.maxMiles}`);
  if (f.postcode) {
    const coords = await coordinates(f.postcode);
    p.set("latitude", coords.latitude); p.set("longitude", coords.longitude);
    p.set("radius", f.radius ?? String(nationwideRadius));
  }
  if (f.sort && sorts[f.sort]) { const [by, order] = sorts[f.sort]; p.set("sort_by", by); p.set("sort_order", order); }
  return p;
}
type Group = { section: Section; drop: Field[]; facet?: string; range?: "price" | "miles"; nearest?: boolean };
type Segment = { end: number; between: number; total: number };
function facetOptions(value: unknown): Option[] {
  if (!Array.isArray(value)) throw new SearchError("The inventory service returned invalid filter options.", 502);
  return value.map(v => {
    const o = object(v), item = scalar(o.item), count = number(o.count);
    if (!item || count === undefined) throw new SearchError("The inventory service returned invalid filter options.", 502);
    return { value: item, count };
  }).filter(o => o.count > 0);
}
// Each segment reports cars before, inside and after it; empty segments are omitted by the provider.
function atOrAbove(value: unknown, edges: number[]): Record<string, number> {
  const raw = object(value);
  const list = "between" in raw || "result" in raw ? [raw] : Object.values(raw).map(object);
  const segments: Segment[] = list.map(o => {
    const end = number(o.end), between = number(o.between) ?? 0;
    if (o.result === "Error" || end === undefined) throw new SearchError("The inventory service returned invalid range options.", 502);
    return { end, between, total: (number(o.before) ?? 0) + between + (number(o.after) ?? 0) };
  });
  const total = segments[0]?.total ?? 0;
  return Object.fromEntries(edges.map(edge => [String(edge), total - segments.reduce((sum, s) => s.end <= edge ? sum + s.between : sum, 0)]));
}
function rangeParam(field: string, edges: number[]) {
  const bounds = [...edges, 100000000];
  return bounds.slice(0, -1).map((start, i) => `${field}|${start}|${bounds[i + 1]}|${bounds[i + 1] - start}`);
}
function groupsFor(f: Filters): Group[] {
  return [
    { section: "car", drop: ["make", "model", "variant"], facet: "make" },
    ...f.make ? [{ section: "car", drop: ["model", "variant"], facet: "model" } as Group] : [],
    ...f.model ? [{ section: "car", drop: ["variant"], facet: "variant" } as Group] : [],
    ...categories.slice(3).map(k => ({ section: "specs", drop: [k], facet: k }) as Group),
    { section: "budget", drop: ["minPrice", "maxPrice"], range: "price" },
    { section: "age", drop: ["minYear", "maxYear"], facet: "year" },
    { section: "age", drop: ["maxMiles"], range: "miles" },
    ...f.postcode ? [{ section: "location", drop: ["radius"], nearest: true } as Group] : [],
  ];
}
const isFree = (g: Group, f: Filters) => !g.nearest && g.drop.every(k => !f[k]);
// Every non-distance request has the shape of a results search for its filters, carrying all counts that are free for
// those filters. A group's request therefore often matches an earlier draft's search and is served from cache.
async function inventoryRequest(filters: Filters, sort: string | undefined, page: number, current: Filters, nearest = false) {
  const params = await parameters(nearest ? filters : { ...filters, sort });
  if (nearest) {
    params.set("rows", "1"); params.set("sort_by", "dist"); params.set("sort_order", "asc");
  } else {
    const start = (page - 1) * 24, free = groupsFor(filters).filter(g => isFree(g, filters));
    params.set("rows", String(Math.min(24, resultWindow - start))); params.set("start", String(start));
    const facets = free.flatMap(g => g.facet ? [g.facet] : []), ranges = free.flatMap(g => g.range ? [g.range] : []);
    if (facets.length) { params.set("facets", facets.map(k => `${k}|0|1000`).join(",")); params.set("facet_sort", "index"); }
    const edges = { price: rangeEdges(priceSteps, current.minPrice, current.maxPrice), miles: rangeEdges(mileageSteps, undefined, current.maxMiles) };
    if (ranges.length) params.set("range_facets", ranges.flatMap(k => rangeParam(k, edges[k])).join(","));
  }
  const unfiltered = !nearest && query(filters) === "" && !sort && page === 1;
  const d = object(await request("/search/car/uk/active", params, nearest ? "counts" : page === 1 && query(filters) === query(current) ? "search" : "counts", unfiltered ? day : 300000));
  if (number(d.num_found) === undefined || !Array.isArray(d.listings)) throw new SearchError("The inventory service returned an unexpected response.", 502);
  return d;
}
// Disjunctive counts: each filter's options are counted with every other filter applied. Groups that need their own
// request are only fetched for sections the user has open; the rest come free with the results search.
const getInventory = cache(async (input: Filters, wanted: Section[] = defaultSections) => {
  const f: Filters = { ...input };
  const sort = f.sort, page = Number(f.page ?? 1);
  delete f.sort; delete f.page;
  const groups = groupsFor(f), baseKey = query(f);
  const plans = new Map<string, { filters: Filters; nearest: boolean }>([[baseKey, { filters: f, nearest: false }]]);
  const computed = groups.map(g => {
    const filters = { ...f };
    for (const k of g.drop) delete filters[k];
    const key = (g.nearest ? "nearest:" : "") + query(filters);
    if (key !== baseKey && !wanted.includes(g.section)) return undefined;
    if (!plans.has(key)) plans.set(key, { filters, nearest: Boolean(g.nearest) });
    return key;
  });
  const results = new Map(await Promise.all([...plans].map(async ([key, p]) =>
    [key, await inventoryRequest(p.filters, sort, key === baseKey ? page : 1, f, p.nearest)] as const)));
  const base = results.get(baseKey)!;
  const counts: FilterCounts = { total: number(base.num_found)!, sections: sections.filter(s => groups.every((g, i) => g.section !== s || computed[i] !== undefined)), options: {} };
  const priceEdges = rangeEdges(priceSteps, f.minPrice, f.maxPrice), mileEdges = rangeEdges(mileageSteps, undefined, f.maxMiles);
  groups.forEach((g, i) => {
    if (computed[i] === undefined) return;
    const d = results.get(computed[i]!)!, facets = object(d.facets), ranges = object(d.range_facets);
    if (g.facet === "year") counts.years = facetOptions(facets.year);
    else if (g.facet) counts.options[g.facet as keyof FilterCounts["options"]] = facetOptions(facets[g.facet]);
    if (g.range === "price") counts.price = atOrAbove(ranges.price, priceEdges);
    if (g.range === "miles") counts.miles = atOrAbove(ranges.miles, mileEdges);
    if (g.nearest) counts.nearest = number(object((d.listings as unknown[])[0]).dist);
  });
  return { cars: (base.listings as unknown[]).map(normalize), total: counts.total, counts };
});
const getCar = cache(async (id: string) => {
  if (!/^[a-zA-Z0-9_-]{1,160}$/.test(id)) throw new SearchError("Invalid listing identifier.", 404);
  return normalize(await request(`/listing/car/uk/${encodeURIComponent(id)}`, new URLSearchParams(), "listing"));
});
function publicError(e: unknown) { return e instanceof SearchError ? e : new SearchError("Something went wrong while loading inventory. Please retry.", 500); }
export { getInventory, getCar, publicError };
