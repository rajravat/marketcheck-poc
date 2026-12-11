import { debugEnabled, snapshot } from "@/lib/telemetry";

function GET(request: Request) {
  if (!debugEnabled()) return new Response("Not found", { status: 404 });
  const since = Number(new URL(request.url).searchParams.get("since"));
  return Response.json(snapshot(Number.isSafeInteger(since) && since > 0 ? since : 0), { headers: { "Cache-Control": "no-store" } });
}
export { GET };
