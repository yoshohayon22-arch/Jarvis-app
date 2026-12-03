/**
 * Horaires TPG en temps réel (transport.opendata.ch) : tram, bus et marche uniquement.
 * POST { action: "trip", from, to, date, time, targetMs } → meilleur trajet arrivant avant targetMs
 * POST { action: "departures", station?, lat, lon }      → prochains départs à l'arrêt le plus proche
 */
import { geocode } from "@/lib/server/geo";
import { cached, fetchJson, guard, json, readBody } from "@/lib/server/guard";
import type { Departure, TripResult, TripStep } from "@/lib/friyday/types";

const BASE = "https://transport.opendata.ch/v1";
const MODES = "&transportations[]=tram&transportations[]=bus";

/** "2026-12-07T14:13:00+0100" → ISO valide */
const iso = (s?: string | null) => (s ? new Date(s.replace(/([+-]\d\d)(\d\d)$/, "$1:$2")).toISOString() : undefined);

interface Loc {
  name?: string | null;
  coordinate?: { x?: number | null; y?: number | null } | null;
}
interface Section {
  journey?: { category?: string; number?: string; to?: string; passList?: { station?: Loc }[] } | null;
  walk?: { duration?: number | null } | null;
  departure: { departure?: string | null; platform?: string | null; station?: Loc | null; location?: Loc | null };
  arrival: { arrival?: string | null; station?: Loc | null; location?: Loc | null };
}
interface Connection {
  from: { departure?: string | null };
  to: { arrival?: string | null };
  sections?: Section[];
}

const co = (l?: Loc | null): [number, number] | null => (l?.coordinate?.x && l.coordinate.y ? [l.coordinate.x, l.coordinate.y] : null);
const placeName = (l?: Loc | null) => l?.name ?? "";

function normalize(c: Connection): TripResult {
  const steps: TripStep[] = (c.sections ?? []).map((s) => {
    const dep = iso(s.departure.departure);
    const arr = iso(s.arrival.arrival);
    const a = co(s.departure.station ?? s.departure.location);
    const b = co(s.arrival.station ?? s.arrival.location);
    const mins = dep && arr ? Math.max(1, Math.round((Date.parse(arr) - Date.parse(dep)) / 60000)) : null;
    if (!s.journey) {
      const w = s.walk?.duration ?? null;
      return {
        walk: true,
        minutes: mins ?? (w ? (w > 90 ? Math.round(w / 60) : w) : null),
        from: placeName(s.departure.station ?? s.departure.location),
        to: placeName(s.arrival.station ?? s.arrival.location),
        dep,
        arr,
        path: [a, b].filter(Boolean) as [number, number][],
      };
    }
    const pass = (s.journey.passList ?? []).map((p) => co(p.station)).filter(Boolean) as [number, number][];
    return {
      walk: false,
      minutes: mins,
      line: s.journey.number ?? "",
      category: s.journey.category ?? "",
      direction: s.journey.to ?? "",
      from: placeName(s.departure.station),
      to: placeName(s.arrival.station),
      dep,
      arr,
      platform: s.departure.platform ?? null,
      stops: Math.max(0, (s.journey.passList ?? []).length - 1),
      path: pass.length > 1 ? pass : ([a, b].filter(Boolean) as [number, number][]),
    };
  });
  // Premier départ réel = début de la première marche s'il y en a une.
  return { status: "ok", dep: steps[0]?.dep ?? iso(c.from.departure), arr: iso(c.to.arrival), steps };
}

const isCoord = (t: string) => /^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(t.trim());
/**
 * L'API TPG comprend mal certaines adresses (« Rue du Rhône 50 » → « Rue du Lac »).
 * Pour une adresse avec numéro, on la localise avec swisstopo et on envoie des coordonnées exactes.
 * Pour un nom de lieu (« Gare Cornavin », « Molard »), l'API TPG connaît mieux ses arrêts : on lui laisse.
 */
async function place(t: string): Promise<string> {
  if (isCoord(t)) return t.replace(/\s+/g, "");
  const hasNumber = /\d/.test(t.replace(/\b12\d\d\b/g, ""));
  if (hasNumber) {
    try {
      const hit = (await geocode(t))[0];
      if (hit) return `${hit.lat.toFixed(5)},${hit.lon.toFixed(5)}`;
    } catch {
      /* on laisse l'API TPG chercher */
    }
  }
  return /gen[eè]v|carouge|lancy|ch[eê]ne|onex|vernier|meyrin|th[oô]nex|cologny|\b12\d\d\b/i.test(t) ? t : `${t}, Genève`;
}
const okDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d\d-\d\d$/.test(s);
const okTime = (s: unknown): s is string => typeof s === "string" && /^\d\d:\d\d$/.test(s);
const okText = (s: unknown, max = 200): s is string => typeof s === "string" && s.trim().length > 0 && s.length <= max;

export async function POST(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const b = await readBody<Record<string, unknown>>(req, 5000);
  if (!b) return json({ error: "bad_request" }, 400);

  try {
    if (b.action === "trip") {
      if (!okText(b.from) || !okText(b.to) || !okDate(b.date) || !okTime(b.time) || typeof b.targetMs !== "number") return json({ error: "bad_request" }, 400);
      const [from, to] = await Promise.all([place(b.from), place(b.to)]);
      const url = `${BASE}/connections?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&date=${b.date}&time=${b.time}&isArrivalTime=1&limit=4${MODES}`;
      const j = (await cached(url, 60_000, () => fetchJson(url))) as { connections?: Connection[] };
      const target = b.targetMs;
      const best = (j.connections ?? [])
        .map((c) => ({ c, arr: c.to.arrival ? Date.parse(iso(c.to.arrival)!) : NaN }))
        .filter((x) => x.arr <= target)
        .sort((x, y) => y.arr - x.arr)[0];
      if (!best) return json({ status: "none" } satisfies TripResult);
      return json(normalize(best.c));
    }

    if (b.action === "departures") {
      let station = okText(b.station) ? b.station.trim() : "";
      if (!station) {
        const lat = Number(b.lat);
        const lon = Number(b.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return json({ error: "bad_request" }, 400);
        const u = `${BASE}/locations?x=${lat.toFixed(5)}&y=${lon.toFixed(5)}&type=station`;
        const near = (await cached(u, 86_400_000, () => fetchJson(u))) as { stations?: { id?: string; name?: string }[] };
        station = near.stations?.find((s) => s.id)?.name ?? "Genève, Rive";
      }
      const u = `${BASE}/stationboard?station=${encodeURIComponent(station)}&limit=12${MODES}`;
      const j = (await cached(u, 30_000, () => fetchJson(u))) as {
        station?: { name?: string };
        stationboard?: { category?: string; number?: string; to?: string; stop?: { departure?: string; delay?: number | null } }[];
      };
      const rows: Departure[] = (j.stationboard ?? []).slice(0, 10).map((r) => ({
        line: r.number ?? "",
        category: r.category ?? "",
        to: r.to ?? "",
        dep: iso(r.stop?.departure) ?? "",
        delay: r.stop?.delay ?? null,
      }));
      return json({ station: j.station?.name ?? station, rows });
    }
    return json({ error: "bad_request" }, 400);
  } catch {
    return json({ status: "error", message: "Les horaires TPG ne répondent pas. Réessaie dans un instant." } satisfies TripResult, 502);
  }
}
