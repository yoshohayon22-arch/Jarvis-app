/** Trajets TPG : couleurs des lignes et explication « comme un pote ». */
import { hm } from "./time";
import type { TripResult, TripStep } from "./types";

const LINE_COLORS: Record<string, string> = { "12": "#F28C00", "14": "#7B3FA0", "15": "#8B5A2B", "17": "#00A6A6", "18": "#D1007A" };
export const lineColor = (cat?: string, num?: string) => (num && LINE_COLORS[num]) || (cat === "T" ? "#1E5BC6" : "#5B6470");
export const stripGe = (s?: string) => (s || "").replace(/^Genève,\s*/, "");

export function stepText(s: TripStep, last: boolean) {
  if (s.walk) {
    const m = s.minutes ? ` ${s.minutes} min` : "";
    return last ? `Finis à pied${s.minutes ? ` : ${s.minutes} min` : ""} jusqu'au rdv.` : `Marche${m} jusqu'à l'arrêt ${stripGe(s.to)}.`;
  }
  const kind = s.category === "T" ? "tram" : "bus";
  const dep = s.dep ? hm(new Date(s.dep)) : "?";
  const stops = s.stops && s.stops > 0 ? ` (${s.stops} arrêt${s.stops > 1 ? "s" : ""})` : "";
  return `Prends le ${kind} ${s.line} direction ${stripGe(s.direction)} à ${dep}${s.platform ? ` (quai ${s.platform})` : ""}. Descends à ${stripGe(s.to)}${stops}.`;
}

export function explainTrip(r: TripResult, rdv: Date) {
  const steps = r.steps ?? [];
  const dep = r.dep ? new Date(r.dep) : null;
  const arr = r.arr ? new Date(r.arr) : null;
  const rides = steps.filter((s) => !s.walk).length;
  const ahead = arr ? Math.round((rdv.getTime() - arr.getTime()) / 60000) : 0;
  const how = rides === 0 ? "Le plus simple, c'est à pied." : rides === 1 ? "Direct, sans changement." : rides === 2 ? "Un changement." : `${rides - 1} changements.`;
  const head = dep && arr ? `Sors à ${hm(dep)}. Tu arrives à ${hm(arr)}, ${ahead} min avant ton rdv. ${how}` : how;
  return { head, lines: steps.map((s, i) => stepText(s, i === steps.length - 1)) };
}
