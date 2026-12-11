"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { money, parseFilters, query, priceSteps, mileageSteps, radii, countBetween, yearsBetween, sections, defaultSections, sectionOf, type Category, type Field, type Filters, type FilterCounts, type Section } from "@/lib/search";

const number = (value: number) => value.toLocaleString("en-GB");
const dependants: Partial<Record<Field, Field[]>> = { make: ["model", "variant"], model: ["variant"], postcode: [] };

function countable(draft: Filters) {
  const clean: Filters = { ...draft, page: undefined };
  try { return { filters: parseFilters(clean), postcodeIgnored: false }; } catch {}
  try { return { filters: parseFilters({ ...clean, postcode: undefined, radius: undefined, sort: clean.sort === "nearest" ? undefined : clean.sort }), postcodeIgnored: Boolean(draft.postcode) }; } catch {}
  return { filters: undefined, postcodeIgnored: false };
}

function SearchForm({ initial = {}, counts: initialCounts, compact = false }: { initial?: Filters; counts: FilterCounts; compact?: boolean }) {
  const router = useRouter();
  const [draft, setDraft] = useState(initial);
  const [loaded, setLoaded] = useState({ key: query(countable(initial).filters ?? {}), counts: initialCounts, error: "" });
  const [changed, setChanged] = useState<Field>();
  const [open, setOpen] = useState<Section[]>(defaultSections);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [pending, start] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);
  const { filters: countFilters, postcodeIgnored } = countable(draft);
  const key = countFilters ? query(countFilters) : null;
  const fresh = key === loaded.key;
  const counts = loaded.counts;
  const wanted = sections.filter(s => open.includes(s));
  const satisfied = fresh && wanted.every(s => counts.sections.includes(s));
  const fetchKey = key === null || satisfied ? null : `${key}${key ? "&" : ""}sections=${wanted.join(",")}`;
  useEffect(() => {
    if (fetchKey === null) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/facets?${fetchKey}`, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Filter counts are unavailable.");
        setLoaded({ key: fetchKey.replace(/&?sections=.*$/, ""), counts: data, error: "" });
      } catch (e) {
        if (!controller.signal.aborted) setLoaded(old => ({ ...old, error: e instanceof Error ? e.message : "Filter counts are unavailable." }));
      }
    }, 600);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [fetchKey, retry]);
  // A control is usable once its section is counted for the current draft. The control just changed stays usable meanwhile,
  // because its own options are counted without its own value.
  const ready = (field: Field) => counts.sections.includes(sectionOf[field]!) && (fresh || field === changed);
  const locked = (field: Field) => !ready(field);
  function toggleSection(section: Section, isOpen: boolean) {
    setOpen(old => isOpen ? old.includes(section) ? old : [...old, section] : old.filter(s => s !== section));
  }
  function group(section: Section, title: string, children: ReactNode) {
    if (compact) return <div className="filter-group">{<h3>{title}</h3>}{children}</div>;
    const active = Object.entries(sectionOf).filter(([f, s]) => s === section && draft[f as Field]).length;
    return <details className="filter-group filter-section" open={open.includes(section)} onToggle={e => toggleSection(section, e.currentTarget.open)}>
      <summary><h3>{title}</h3>{active > 0 && <span className="section-badge">{active} selected</span>}</summary>
      {open.includes(section) && !counts.sections.includes(section) && <p className="field-hint" role="status">Loading counts…</p>}
      {children}
    </details>;
  }
  function update(field: Field, value: string) {
    setChanged(field);
    setDraft(old => {
      const next = { ...old, [field]: value };
      for (const k of dependants[field] ?? []) next[k] = "";
      if (field === "postcode" && !value) { next.radius = ""; if (old.sort === "nearest") next.sort = ""; }
      return next;
    });
  }
  function clearButton(field: Field, label: string) {
    return draft[field] ? <button type="button" className="clear-field" aria-label={`Clear ${label.toLowerCase()}`} onClick={() => update(field, "")}>Clear ✕</button> : null;
  }
  function wrap(field: Field, label: string, control: ReactNode) {
    return <div className="field-wrap" key={field}>{control}{clearButton(field, label)}</div>;
  }
  function select(field: Category, label: string, parentMissing = false) {
    const options = counts.options[field] ?? [];
    const selected = draft[field];
    const waiting = !fresh && (dependants[changed ?? "page"] ?? []).includes(field) || !counts.sections.includes(sectionOf[field]!);
    return wrap(field, label, <label className="field"><span>{label}</span>
      <select name={field} value={selected ?? ""} disabled={parentMissing || waiting || locked(field)} onChange={e => update(field, e.target.value)}>
        <option value="">{waiting ? `Loading ${label.toLowerCase()}s…` : `Any ${label.toLowerCase()}`}</option>
        {selected && !options.some(o => o.value === selected) && <option value={selected}>{selected}{counts.sections.includes(sectionOf[field]!) ? " (0)" : ""}</option>}
        {!waiting && options.map(o => <option key={o.value} value={o.value}>{o.value} ({number(o.count)})</option>)}
      </select></label>);
  }
  function rangeSelect(field: Field, label: string, any: string, options: { value: number; count?: number; text: string }[]) {
    const selected = draft[field];
    const shown = options.filter(o => o.count === undefined || o.count > 0 || String(o.value) === selected);
    if (selected && !shown.some(o => String(o.value) === selected)) shown.unshift({ value: Number(selected), text: selected });
    return wrap(field, label, <label className="field"><span>{label}</span>
      <select name={field} value={selected ?? ""} disabled={locked(field)} onChange={e => update(field, e.target.value)}>
        <option value="">{any}</option>
        {shown.map(o => <option key={o.value} value={o.value}>{o.text}{o.count !== undefined ? ` (${number(o.count)})` : ""}</option>)}
      </select></label>);
  }
  const value = (field: Field) => draft[field] ? Number(draft[field]) : undefined;
  const steps = (list: number[], selected?: number) => [...new Set([...list, ...selected === undefined ? [] : [selected]])].sort((a, b) => a - b);
  const minPrice = value("minPrice"), maxPrice = value("maxPrice"), minYear = value("minYear"), maxYear = value("maxYear");
  const priceMin = steps(priceSteps, minPrice).filter(v => maxPrice === undefined || v <= maxPrice).map(v => ({ value: v, count: countBetween(counts.price ?? {}, v, maxPrice), text: money(v) }));
  const priceMax = steps(priceSteps, maxPrice).filter(v => minPrice === undefined || v >= minPrice).map(v => ({ value: v, count: countBetween(counts.price ?? {}, minPrice, v), text: money(v) }));
  const years = (counts.years ?? []).map(o => Number(o.value)).sort((a, b) => a - b);
  const yearMin = years.filter(y => maxYear === undefined || y <= maxYear).map(y => ({ value: y, count: yearsBetween(counts.years ?? [], y, maxYear), text: String(y) }));
  const yearMax = years.filter(y => minYear === undefined || y >= minYear).reverse().map(y => ({ value: y, count: yearsBetween(counts.years ?? [], minYear, y), text: String(y) }));
  const miles = steps(mileageSteps, value("maxMiles")).map(v => ({ value: v, count: countBetween(counts.miles ?? {}, undefined, v), text: `Up to ${number(v)} miles` }));
  const validPostcode = Boolean(draft.postcode) && !postcodeIgnored;
  const empty = fresh && counts.total === 0;
  const label = key === null ? "Check your filters" : !fresh && !loaded.error ? "Updating…" : loaded.error && !fresh ? (compact ? "Search cars" : "Show cars") : empty ? "No cars match" : `${compact ? "Search" : "Show"} ${number(counts.total)} ${counts.total === 1 ? "car" : "cars"}`;
  const content = <form aria-busy={!fresh} onSubmit={e => {
    e.preventDefault();
    try {
      const parsed = parseFilters({ ...draft, page: undefined });
      setError("");
      start(() => router.push(`/cars?${query(parsed)}`));
      dialog.current?.close();
    } catch (e) { setError(e instanceof Error ? e.message : "Please check your filters."); }
  }}>
    <div className="filter-heading"><h2>{compact ? "Find your next car" : "Refine your search"}</h2><button className="text-button" type="button" onClick={() => { setChanged(undefined); setDraft({}); setError(""); }}>Reset</button></div>
    <div className={compact ? "home-fields" : "filter-fields"}>
      {group("location", "Where are you looking?", <>
        {wrap("postcode", "Postcode", <label className="field"><span>Postcode</span><input name="postcode" type="text" maxLength={9} value={draft.postcode ?? ""} placeholder="UK-wide, or enter postcode" onChange={e => update("postcode", e.target.value)} autoComplete="postal-code" /></label>)}
        {postcodeIgnored && <p className="field-hint">Enter a full UK postcode to search by distance.</p>}
        {wrap("radius", "Distance", <label className="field"><span>Distance</span><select name="radius" value={draft.radius ?? ""} disabled={!validPostcode || locked("radius")} onChange={e => update("radius", e.target.value)}>
          <option value="">Nationwide</option>
          {radii.map(r => { const none = !ready("radius") || counts.nearest === undefined || r < counts.nearest; return <option key={r} value={r} disabled={none && draft.radius !== String(r)}>Within {r} miles{validPostcode && ready("radius") && none ? " (no cars)" : ""}</option>; })}
        </select></label>)}
        {validPostcode && ready("radius") && counts.nearest !== undefined && <p className="field-hint">Nearest match is {counts.nearest.toFixed(1)} miles away.</p>}
      </>)}
      {group("car", "The car", <>{select("make", "Make")}{select("model", "Model", !draft.make)}{!compact && select("variant", "Variant", !draft.model)}</>)}
      {group("budget", "Your budget", <div className="field-pair">{rangeSelect("minPrice", "Min price", "No min", priceMin)}{rangeSelect("maxPrice", "Max price", "No max", priceMax)}</div>)}
      {!compact && <>{group("age", "Age & mileage", <><div className="field-pair">{rangeSelect("minYear", "From year", "Any", yearMin)}{rangeSelect("maxYear", "To year", "Any", yearMax)}</div>{rangeSelect("maxMiles", "Max mileage", "Any mileage", miles)}</>)}
        {group("specs", "Make it yours", <>{select("fuel_type", "Fuel type")}{select("transmission", "Transmission")}{select("body_type", "Body type")}{select("base_ext_color", "Colour")}<div className="field-pair">{select("doors", "Doors")}{select("seating_capacity", "Seats")}</div></>)}</>}
    </div>
    {loaded.error && !fresh && <p role="alert" className="field-error">{loaded.error} <button type="button" className="text-button" onClick={() => setRetry(retry + 1)}>Retry</button></p>}
    {empty && <p role="alert" className="field-error">No cars match these filters. Try a wider distance or remove a filter.</p>}
    {error && <p className="field-error" role="alert">{error}</p>}
    <p className="sr-only" role="status">{fresh ? `${number(counts.total)} cars match` : "Updating counts"}</p>
    <div className="filter-actions"><button className="button" type="submit" disabled={pending || key === null || empty || (!fresh && !loaded.error)}>{pending ? "Finding your cars…" : label} <span aria-hidden="true">↗</span></button>{compact && <Link href="/cars" className="all-filters">Explore all cars & filters →</Link>}</div>
  </form>;
  return compact ? <div className="home-search">{content}</div> : <><div className="desktop-filters">{content}</div><button className="mobile-filter-button button secondary" onClick={() => dialog.current?.showModal()}>☷ Filters & search</button><dialog ref={dialog} className="filter-dialog" onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}><div className="drawer-top"><span className="eyebrow">FIND YOUR NEXT CHAPTER</span><button aria-label="Close filters" onClick={() => dialog.current?.close()}>✕</button></div>{content}</dialog></>;
}
function SortSelect({ filters }: { filters: Filters }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return <label className="sort-field"><span>Sort by</span><select aria-label="Sort cars" value={filters.sort ?? ""} disabled={pending} onChange={e => start(() => router.push(`/cars?${query({ ...filters, sort: e.target.value, page: undefined })}`))}><option value="">Recommended</option><option value="nearest" disabled={!filters.postcode}>Nearest first{!filters.postcode ? " (add postcode)" : ""}</option><option value="priceAsc">Price: low to high</option><option value="priceDesc">Price: high to low</option><option value="mileage">Lowest mileage</option><option value="newest">Newest listed</option></select></label>;
}
export { SearchForm, SortSelect };
