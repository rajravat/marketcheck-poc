import { getInventory, publicError } from "@/lib/marketcheck";
import { parseFilters, parseSections } from "@/lib/search";

async function GET(request: Request) {
  try {
    const { sections, ...params } = Object.fromEntries(new URL(request.url).searchParams);
    const filters = parseFilters(params);
    delete filters.page;
    return Response.json((await getInventory(filters, parseSections(sections))).counts);
  } catch (e) {
    const error = publicError(e);
    return Response.json({ error: error.message }, { status: error.status });
  }
}
export { GET };
