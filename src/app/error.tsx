"use client";
import Link from "next/link";
function ErrorPage({ reset }: { reset: () => void }) { return <main id="main" className="page-width error-page"><h1>A small roadblock.</h1><p role="alert">This page could not be loaded. Please try again.</p><div className="inline-actions"><button className="button" onClick={reset}>Try again ↻</button><Link className="button secondary" href="/cars">Find a car</Link></div></main>; }
export default ErrorPage;
