function Loading() { return <main id="main" className="page-width loading-page" aria-busy="true"><p className="eyebrow">FINDING YOUR NEXT CHAPTER</p><h1>Good things are on the way.</h1><p role="status">Loading sample inventory…</p><div className="skeleton-grid">{[1, 2, 3].map(n => <div className="skeleton" key={n} />)}</div></main>; }
export default Loading;
