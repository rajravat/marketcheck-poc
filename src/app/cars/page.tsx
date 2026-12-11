import Link from "next/link";
import { SearchForm, SortSelect } from "@/components/search-form";
import { CarCard } from "@/components/inventory";
import { getFilterCounts, publicError, searchCars } from "@/lib/marketcheck";
import { labels, money, parseFilters, query, resultWindow, type Filters, type Field } from "@/lib/search";

const metadata = { title: "Find a car" };

function withoutFilter(filters: Filters, key: Field) {
  const next = { ...filters, page: undefined };
  delete next[key];
  if (key === "make") { delete next.model; delete next.variant; }
  if (key === "model") delete next.variant;
  if (key === "postcode") {
    delete next.radius;
    if (next.sort === "nearest") delete next.sort;
  }
  return next;
}

async function Cars({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const result = await (async () => {
    const filters = parseFilters(await searchParams);
    const [counts, data] = await Promise.all([getFilterCounts(filters), searchCars(filters)]);
    return { filters, counts, data };
  })().then(data => ({ data, error: null })).catch(e => ({ data: null, error: publicError(e) }));
  if (!result.data) return (
    <main id="main" className="page-width error-page">
      <p className="eyebrow">A SMALL ROADBLOCK</p><h1>Let’s try a different route.</h1>
      <div role="alert" className="error-box">{result.error?.message}</div>
      <div className="inline-actions"><Link className="button" href="/cars">Reset search ↻</Link><Link className="button secondary" href="/">Back home</Link></div>
    </main>
  );
  const { filters, counts, data } = result.data;
  const page = Number(filters.page ?? 1);
  const accessible = Math.min(data.total, resultWindow);
  const pages = Math.ceil(accessible / 24);
  const chips = Object.entries(filters).filter(([k]) => !["page", "sort"].includes(k));
  return (
    <main id="main" className="page-width results-page">
      <div className="results-intro">
        <p className="eyebrow">YOUR NEXT CHAPTER STARTS HERE</p>
        <h1>A good car. A great fit.</h1><p>Explore the sample collection. Find what moves you.</p>
      </div>
      <div className="results-layout">
        <aside className="filters-column"><SearchForm key={query(filters)} initial={filters} counts={counts} /></aside>
        <section className="results-content" aria-label="Search results">
          <div className="results-toolbar">
            <div><h2>{data.total.toLocaleString("en-GB")} {data.total === 1 ? "car" : "cars"} found</h2>
              <p>{filters.postcode ? `Around ${filters.postcode}${filters.radius ? ` · within ${filters.radius} miles` : " · nationwide"}` : "Across the United Kingdom"}</p>
            </div>
            <SortSelect filters={filters} />
          </div>
          {chips.length > 0 && <div className="chips" aria-label="Applied filters">
            {chips.map(([key, value]) => <Link key={key} href={`/cars?${query(withoutFilter(filters, key as Field))}`} prefetch={false} className="chip" aria-label={`Remove ${labels[key as Field]} filter`}>{labels[key as Field]}{value !== "true" ? `: ${key === "minPrice" || key === "maxPrice" ? money(Number(value)) : key === "maxMiles" ? `${Number(value).toLocaleString("en-GB")} miles` : value}` : ""}<span>×</span></Link>)}
            <Link href="/cars" prefetch={false} className="clear-link">Clear all</Link>
          </div>}
          <div className="collection-note"><span>✳</span><p>Real listings, sample collection. <strong>Always check price and availability with the dealer.</strong></p></div>
          {data.total > resultWindow && <p className="window-note">This sandbox permits browsing the first {resultWindow.toLocaleString("en-GB")} matches. Refine your filters to explore a more specific collection.</p>}
          {data.cars.length ? <>
            <div className="car-grid">{data.cars.map(car => <CarCard key={car.id} car={car} filters={filters} />)}</div>
            <nav className="pagination" aria-label="Results pages">
              {page > 1 ? <Link prefetch={false} className="button secondary" href={`/cars?${query({ ...filters, page: String(page - 1) })}`}>← Previous</Link> : <span />}
              <span>Page <strong>{page}</strong> of {pages || 1}</span>
              {page < pages ? <Link prefetch={false} className="button secondary" href={`/cars?${query({ ...filters, page: String(page + 1) })}`}>Next →</Link> : <span />}
            </nav>
            <p className="pagination-note">Showing {(page - 1) * 24 + 1}–{Math.min(page * 24, accessible)} of {data.total.toLocaleString("en-GB")} sample cars</p>
          </> : <div className="empty-state">
            <span className="empty-symbol">⌕</span>
            <h2>{page > 1 ? "You’ve reached the end of this search." : "The right one is still out there."}</h2>
            <p>{page > 1 ? "Return to page one or adjust your filters." : "Try a wider distance, a different budget or fewer filters."}</p>
            <Link className="button" href={page > 1 ? `/cars?${query({ ...filters, page: undefined })}` : "/cars"}>{page > 1 ? "Back to page one" : "Explore all cars"} ↗</Link>
          </div>}
        </section>
      </div>
    </main>
  );
}
export { metadata };
export default Cars;
