/**
 * Géocodage d'une adresse à Genève : geo.admin.ch (swisstopo) d'abord, Nominatim (OpenStreetMap) en secours.
 * POST { q } → { results: [{ label, lat, lon }] }
 */
import { geocode } from "@/lib/server/geo";
import { guard, json, readBody } from "@/lib/server/guard";

export async function POST(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const b = await readBody<{ q?: unknown }>(req, 2000);
  const q = typeof b?.q === "string" ? b.q.trim() : "";
  if (!q || q.length > 200) return json({ error: "bad_request" }, 400);
  try {
    return json({ results: await geocode(q) });
  } catch {
    return json({ error: "unavailable" }, 502);
  }
}
