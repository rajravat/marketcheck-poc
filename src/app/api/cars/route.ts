import { searchCars, publicError } from "@/lib/marketcheck";
import { parseFilters } from "@/lib/search";
async function GET(request: Request) {
  try { return Response.json(await searchCars(parseFilters(Object.fromEntries(new URL(request.url).searchParams)))); }
  catch (e) { const error = publicError(e); return Response.json({ error: error.message }, { status: error.status }); }
}
export { GET };
