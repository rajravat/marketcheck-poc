"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { money, query, safeUrl, type Car, type Filters } from "@/lib/search";

const storageKey = "motorlane-favourites-v1";
const empty = "[]";
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback); window.addEventListener("motorlane-saved", callback);
  return () => { window.removeEventListener("storage", callback); window.removeEventListener("motorlane-saved", callback); };
}
function snapshot() { try { return window.localStorage.getItem(storageKey) ?? empty; } catch { return "unavailable"; } }
function isSavedCar(value: unknown): value is Car {
  if (!value || typeof value !== "object") return false;
  const car = value as Record<string, unknown>;
  const strings = ["id", "title", "make", "model", "variant", "fuel", "transmission", "body", "colour", "doors", "seats", "engine", "writeoff", "dealer", "city", "postcode", "phone", "website", "listingUrl", "description"];
  return strings.every(key => typeof car[key] === "string")
    && typeof car.id === "string" && /^[a-zA-Z0-9_-]{1,160}$/.test(car.id)
    && ["photos", "features"].every(key => Array.isArray(car[key]) && car[key].every(item => typeof item === "string"))
    && ["year", "price", "miles", "distance"].every(key => car[key] === undefined || typeof car[key] === "number" && Number.isFinite(car[key]) && car[key] >= 0)
    && (car.ulez === undefined || typeof car.ulez === "boolean")
    && typeof car.expired === "boolean";
}
function useSaved() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => empty);
  const parsed = useMemo((): { cars: Car[]; error: string } => {
    if (raw === "unavailable") return { cars: [], error: "Device storage is unavailable. Saved cars cannot be read in this browser." };
    try {
      const value: unknown = JSON.parse(raw);
      if (!Array.isArray(value) || !value.every(isSavedCar)) return { cars: [], error: "Your saved-car data could not be read. It has not been deleted or overwritten." };
      return { cars: value, error: "" };
    } catch { return { cars: [], error: "Your saved-car data could not be read. It has not been deleted or overwritten." }; }
  }, [raw]);
  function toggle(car: Car) {
    if (parsed.error) throw new Error(parsed.error);
    const next = parsed.cars.some(c => c.id === car.id) ? parsed.cars.filter(c => c.id !== car.id) : [...parsed.cars, car];
    window.localStorage.setItem(storageKey, JSON.stringify(next));
    window.dispatchEvent(new Event("motorlane-saved"));
  }
  return { ...parsed, toggle };
}
function SaveButton({ car }: { car: Car }) {
  const { cars, toggle, error: storageError } = useSaved();
  const [error, setError] = useState("");
  const saved = cars.some(c => c.id === car.id);
  return <div className="save-wrap"><button type="button" className={`save-button ${saved ? "saved" : ""}`} aria-label={`${saved ? "Remove" : "Save"} ${car.title}`} aria-pressed={saved} onClick={() => { try { toggle(car); setError(""); } catch { setError(storageError || "Your browser could not save this car. Check device storage permissions."); } }}>{saved ? "♥" : "♡"}</button>{error && <span className="save-error" role="alert">{error}</span>}</div>;
}
function CarPhoto({ src, alt, className = "" }: { src?: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  const url = safeUrl(src);
  return !url || failed ? <div className={`photo-placeholder ${className}`}><span aria-hidden="true">⌁</span><p>Photo unavailable</p></div> :
    // Original dealer photos are deliberately not sent through an authenticated image cache.
    // eslint-disable-next-line @next/next/no-img-element
    <img className={className} src={url} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
}
function CarCard({ car, filters, savedView = false }: { car: Car; filters?: Filters; savedView?: boolean }) {
  const qs = filters ? query(filters) : "";
  const href = `/cars/${encodeURIComponent(car.id)}${savedView ? "?from=saved" : qs ? `?${qs}` : ""}`;
  return <article className="car-card">
    <div className="card-image"><Link href={href} prefetch={false} aria-label={`View ${car.title}`}><CarPhoto src={car.photos[0]} alt={car.title} /></Link><SaveButton car={car} /><span className="photo-count">▧ {car.photos.length || "No"} photos</span></div>
    <div className="card-content"><div className="card-topline"><span>{car.year ?? "Year unavailable"}</span><span>{car.ulez === true ? "ULEZ compliant" : car.ulez === false ? "Not ULEZ compliant" : "ULEZ unknown"}</span></div>
      <Link href={href} prefetch={false} className="car-title">{car.make && car.model ? `${car.make} ${car.model}` : car.title}</Link><p className="variant">{car.variant || car.title}</p>
      <div className="spec-tags">{[car.miles === undefined ? "Mileage unknown" : `${car.miles.toLocaleString("en-GB")} miles`, car.fuel, car.transmission].filter(Boolean).map(s => <span key={s}>{s}</span>)}</div>
      <div className="card-price">{money(car.price)}</div><div className="dealer-line"><span>⌖ {car.city || "Location not supplied"}{car.distance !== undefined ? ` · ${car.distance.toFixed(1)} miles` : ""}</span><span aria-hidden="true">↗</span></div>
      <p className="dealer-name">{car.dealer || "Dealer details on listing"}</p>{savedView && <p className="saved-note">Saved snapshot · open to check current sample details</p>}
    </div>
  </article>;
}
function SavedCars() {
  const { cars, error } = useSaved();
  return <>{error && <div role="alert" className="error-box">{error}</div>}<div className="section-title"><div><p className="eyebrow">YOUR SHORTLIST</p><h1>Good finds. Kept close.</h1><p className="muted">{cars.length} saved {cars.length === 1 ? "car" : "cars"} on this device. No account needed.</p></div><Link className="button secondary" href="/cars">Explore cars ↗</Link></div>
    {cars.length ? <><div className="info-box">Saved cars are device-local snapshots, not availability guarantees. A changed or unavailable listing stays in your shortlist until you remove it.</div><div className="car-grid saved-grid">{cars.map(car => <CarCard key={car.id} car={car} savedView />)}</div></> : !error && <div className="empty-state"><span className="empty-symbol">♡</span><h2>A little room for possibility.</h2><p>Tap the heart on a car you like. You can compare your favourites here later.</p><Link className="button" href="/cars">Find your first favourite ↗</Link></div>}</>;
}
function Gallery({ car }: { car: Car }) {
  const [index, setIndex] = useState(0);
  const count = car.photos.length;
  return <section className="gallery" aria-label="Vehicle photo gallery" onKeyDown={e => { if (e.key === "ArrowRight" && count) setIndex((index + 1) % count); if (e.key === "ArrowLeft" && count) setIndex((index - 1 + count) % count); }}>
    <div className="gallery-main"><CarPhoto key={car.photos[index] ?? "none"} src={car.photos[index]} alt={`${car.title}, photo ${index + 1}`} />{count > 1 && <><button className="gallery-prev" aria-label="Previous photo" onClick={() => setIndex((index - 1 + count) % count)}>←</button><button className="gallery-next" aria-label="Next photo" onClick={() => setIndex((index + 1) % count)}>→</button></>}<span className="photo-count" aria-live="polite">{count ? `${index + 1} / ${count}` : "No photos supplied"}</span></div>
    {count > 1 && <div className="gallery-thumbs">{car.photos.map((src, i) => <button key={`${src}-${i}`} aria-label={`Show photo ${i + 1}`} aria-pressed={i === index} onClick={() => setIndex(i)}><CarPhoto src={src} alt="" /></button>)}</div>}
  </section>;
}
export { CarCard, CarPhoto, SaveButton, SavedCars, Gallery };
