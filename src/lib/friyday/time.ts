/** Petits outils de date. Tout est calculé dans le fuseau de l'appareil (Genève pour Yosh). */
export const pad = (n: number) => String(n).padStart(2, "0");
export const uid = () => Math.random().toString(36).slice(2, 9);
export const DAYS = ["dim", "lun", "mar", "mer", "jeu", "ven", "sam"];
export const DAYSL = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
export const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

export const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** "2026-12-04T16:32" : heure locale, sans fuseau (c'est ce qu'on stocke). */
export const localIso = (d: Date) => `${ymd(d)}T${hm(d)}`;
export function parseLocal(s: string): Date {
  const m = String(s).match(/^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d))?/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0)) : new Date(s);
}
export const sod = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addD = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
export const sameDay = (a: Date, b: Date) => ymd(a) === ymd(b);
export const fullDay = (d: Date) => `${DAYSL[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
export function dayLabel(d: Date) {
  const diff = Math.round((sod(d).getTime() - sod(new Date()).getTime()) / 864e5);
  if (diff === 0) return "aujourd'hui";
  if (diff === 1) return "demain";
  if (diff === -1) return "hier";
  return fullDay(d);
}
export const shortDay = (d: Date) => (sameDay(d, new Date()) ? hm(d) : `${DAYS[d.getDay()]} ${d.getDate()}`);
export const durTxt = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${min % 60 ? pad(min % 60) : ""}`);
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
