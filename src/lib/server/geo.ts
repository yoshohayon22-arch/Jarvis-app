import "server-only";

import { cached, fetchJson } from "./guard";
import type { GeoHit } from "@/lib/friyday/types";

const withCity = (q: string) => (/gen[eè]v|carouge|lancy|ch[eê]ne|onex|vernier|meyrin|th[oô]nex|cologny|\b12\d\d\b/i.test(q) ? q : `${q} Genève`);

async function geoAdmin(q: string): Promise<GeoHit[]> {
  const u = `https://api3.geo.admin.ch/rest/services/api/SearchServer?searchText=${encodeURIComponent(q)}&type=locations&limit=5&sr=4326`;
  const j = (await fetchJson(u)) as { results?: { attrs?: { label?: string; lat?: number; lon?: number } }[] };
  return (j.results ?? [])
    .filter((r) => r.attrs?.lat && r.attrs.lon && r.attrs.label)
    .map((r) => ({ label: r.attrs!.label!.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(), lat: r.attrs!.lat!, lon: r.attrs!.lon! }));
}
async function nominatim(q: string): Promise<GeoHit[]> {
  const u = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&limit=5&countrycodes=ch&accept-language=fr`;
  const j = (await fetchJson(u)) as { display_name?: string; lat?: string; lon?: string }[];
  return (Array.isArray(j) ? j : []).map((r) => ({ label: r.display_name ?? "", lat: Number(r.lat), lon: Number(r.lon) })).filter((r) => r.label && Number.isFinite(r.lat));
}

/** Géocodage : geo.admin.ch (swisstopo) d'abord, Nominatim (OpenStreetMap) en secours. Résultats gardés 24 h. */
export function geocode(raw: string): Promise<GeoHit[]> {
  const q = withCity(raw.trim());
  return cached(`geo:${q.toLowerCase()}`, 86_400_000, async () => {
    try {
      const r = await geoAdmin(q);
      if (r.length) return r;
    } catch {
      /* on passe au secours */
    }
    return nominatim(q);
  });
}
