import { getInventory, publicError } from "@/lib/marketcheck";
import { parseFilters } from "@/lib/search";

async function GET(request: Request) {
  try {
    const { cars, total } = await getInventory(parseFilters(Object.fromEntries(new URL(request.url).searchParams)));
    return Response.json({ cars, total });
  } catch (e) {
    const error = publicError(e);
    return Response.json({ error: error.message }, { status: error.status });
  }
}
export { GET };
