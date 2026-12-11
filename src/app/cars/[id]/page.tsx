import Link from "next/link";
import { getCar, publicError } from "@/lib/marketcheck";
import { money, parseFilters, query } from "@/lib/search";
import { Gallery, SaveButton } from "@/components/inventory";

const metadata = { title: "Vehicle details" };

async function CarDetails({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const search = await searchParams;
  let back = "/cars";
  try {
    back = search.from === "saved" ? "/favourites" : `/cars?${query(parseFilters(search))}`;
  } catch {
    back = "/cars";
  }
  const result = await getCar((await params).id)
    .then(car => ({ car, error: null }))
    .catch(e => ({ car: null, error: publicError(e) }));
  if (!result.car) return (
    <main id="main" className="page-width error-page">
      <Link className="back-link" href={back}>← Back</Link>
      <h1>This car has taken a different road.</h1>
      <p role="alert">{result.error?.message}</p>
      <p className="muted">Any saved snapshot stays in your shortlist. You can remove it there, or try opening it again later.</p>
      <Link className="button" href="/favourites">Your saved cars ♡</Link>
    </main>
  );
  const car = result.car;
  const title = [car.make, car.model].filter(Boolean).join(" ") || car.title;
  const specs = [
    ["Year", car.year],
    ["Mileage", car.miles === undefined ? undefined : `${car.miles.toLocaleString("en-GB")} miles`],
    ["Fuel", car.fuel], ["Transmission", car.transmission], ["Body type", car.body],
    ["Colour", car.colour], ["Doors", car.doors], ["Seats", car.seats],
    ["Engine", car.engine],
    ["ULEZ", car.ulez === true ? "Compliant" : car.ulez === false ? "Not compliant" : "Unknown"],
    ["Insurance write-off", car.writeoff || "Not supplied"],
  ];
  return (
    <main id="main" className="page-width details-page">
      <Link href={back} className="back-link">← Back to {search.from === "saved" ? "saved cars" : "your search"}</Link>
      {car.expired && <div role="status" className="error-box">This is an expired sample listing. It remains saved until you remove it. Contact the dealer for current information.</div>}
      <div className="detail-layout">
        <div>
          <Gallery car={car} />
          <section className="detail-section">
            <p className="eyebrow">GET TO KNOW THIS CAR</p><h2>The essentials.</h2>
            <dl className="spec-grid">{specs.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? "Not supplied"}</dd></div>)}</dl>
          </section>
          <section className="detail-section">
            <h2>From the seller.</h2>
            <p className="seller-description">{car.description || "No seller description was supplied for this sample listing."}</p>
          </section>
          {car.features.length > 0 && <section className="detail-section"><h2>A few nice extras.</h2><ul className="features-list">{car.features.map(f => <li key={f}>{f}</li>)}</ul></section>}
        </div>
        <aside className="detail-summary">
          <div className="detail-label"><span className="eyebrow">YOUR NEXT MAYBE</span><SaveButton car={car} /></div>
          <h1>{title}</h1>
          <p className="detail-variant">{car.variant || car.title}</p>
          <div className="detail-price">{money(car.price)}</div>
          <p className="muted">Advertised sample price · not a valuation</p>
          <div className="summary-tags"><span>{car.year ?? "Year unknown"}</span><span>{car.fuel || "Fuel unknown"}</span><span>{car.transmission || "Gearbox unknown"}</span></div>
          <hr /><p className="eyebrow">MEET THE DEALER</p>
          <h2>{car.dealer || "Dealer name not supplied"}</h2>
          <p className="dealer-address">⌖ {[car.city, car.postcode].filter(Boolean).join(", ") || "Location not supplied"}</p>
          {car.listingUrl && <a className="button" href={car.listingUrl} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">View dealer listing ↗</a>}
          {car.phone && <a className="button secondary" href={`tel:${car.phone.replace(/[^\d+]/g, "")}`}>Call {car.phone}</a>}
          {car.website && <a className="dealer-website" href={car.website} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Visit dealer website ↗</a>}
          {!car.phone && !car.listingUrl && !car.website && <p className="info-box">No dealer contact links were supplied for this sample.</p>}
          <div className="detail-disclaimer"><span>✳</span><p>This is sandbox inventory, not live availability. Confirm price, specification, vehicle history and ULEZ status directly before making any decision.</p></div>
        </aside>
      </div>
    </main>
  );
}
export { metadata };
export default CarDetails;
