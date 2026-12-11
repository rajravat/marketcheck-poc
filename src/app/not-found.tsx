import Link from "next/link";
function NotFound() { return <main id="main" className="page-width error-page"><p className="eyebrow">404 · WRONG TURN</p><h1>There’s nothing parked here.</h1><Link className="button" href="/cars">Explore cars ↗</Link></main>; }
export default NotFound;
