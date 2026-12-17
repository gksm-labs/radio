import { search } from "../lib/search";
import { parseLink } from "../lib/music";

export async function searchResponse(params: URLSearchParams) {
  const q = params.get("q")?.trim() || "";
  if (q.length < 2 || q.length > (parseLink(q) ? 1024 : 120) || (/^https?:/i.test(q) && !parseLink(q))) {
    return Response.json([], { status: 400 });
  }
  try {
    return Response.json(await search(q, params.get("type") === "video"), {
      headers: { "Cache-Control": "private, max-age=120" }
    });
  } catch {
    return Response.json([], { status: 503 });
  }
}
