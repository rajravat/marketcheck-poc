import Link from "next/link";
import { getFilterCounts, searchCars, publicError } from "@/lib/marketcheck";
import { SearchForm } from "@/components/search-form";
import { CarCard, CarPhoto } from "@/components/inventory";

async function Home() {
    const result = await Promise.all([getFilterCounts({}), searchCars({})]).then(data => ({ data, error: null })).catch(e => ({ data: null, error: publicError(e) }));
    if (!result.data) return <main id="main" className="page-width error-page"><p className="eyebrow">LET’S GET YOU BACK ON THE ROAD</p><h1>We hit a small roadblock.</h1><p role="alert">{result.error?.message}</p><Link className="button" href="/">Try again ↻</Link></main>;
    const [counts, inventory] = result.data;
    return <main id="main"><section className="hero"><div className="hero-photo"><CarPhoto src={inventory.cars[0]?.photos[0]} alt="" /></div><div className="hero-shade" /><div className="hero-content"><p className="eyebrow"><span className="tiny-star">✳</span> LESS SCROLLING. MORE GOING.</p><h1>Your next chapter.<br /><em>Parked right here.</em></h1><p className="hero-description">Big adventures. Small errands. Everything in between.<br className="desktop-break" /> Find the car that fits your kind of life.</p><div className="hero-tags"><span>UK-wide discovery</span><span>No account. No fuss.</span></div></div><div className="hero-caption">A new perspective on finding your next car <span>↗</span></div></section>
      <div className="home-search-wrap"><SearchForm counts={counts} compact /></div>
      <section className="intro-strip page-width"><div><span className="step-num">01</span><h3>Your search. Your rules.</h3><p>From budget to boot space, get specific about what matters.</p></div><div><span className="step-num">02</span><h3>Keep the contenders.</h3><p>A heart is all it takes. Your shortlist stays on this device.</p></div><div><span className="step-num">03</span><h3>Straight to the dealer.</h3><p>Found your kind of car? Get the details from the source.</p></div></section>
      <section className="home-inventory page-width"><div className="section-title"><div><p className="eyebrow">A LITTLE INSPIRATION</p><h2>Meet your next maybe.</h2><p className="muted">A few finds from the sample collection. Yours to explore.</p></div><Link href="/cars" className="text-link">Explore all {inventory.total.toLocaleString("en-GB")} cars ↗</Link></div><div className="car-grid saved-grid">{inventory.cars.slice(0, 3).map(car => <CarCard key={car.id} car={car} />)}</div></section>
      <section className="closing-panel page-width"><span className="eyebrow">THE ROAD IS YOURS</span><h2>Less endless searching.<br />More new beginnings.</h2><Link href="/cars" className="button lime">Find your next car ↗</Link><span className="closing-art" aria-hidden="true">↗</span></section>
    </main>;
}
export default Home;
