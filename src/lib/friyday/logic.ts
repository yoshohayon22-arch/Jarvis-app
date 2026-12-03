/** Logique pure de Friyday (sans React) : créneaux libres, priorités mails, écoles. */
import { BLOCKS, CAT, CATORDER, inBlock, nextBlock, SCHOOLS, NF, shortSchool } from "./data";
import { addD, dayLabel, fullDay, hm, localIso, parseLocal, sod } from "./time";
import type { CalEvent, Mail, MailState, Proposal, School, Settings, StoredEvent } from "./types";

export function storedToEvent(e: StoredEvent): CalEvent {
  return { ...e, start: parseLocal(e.start), end: parseLocal(e.end) };
}

/* ---------- créneaux libres : plage réglée, hors Chabbat/fêtes, hors rdv et propositions en attente, jamais dans le passé ---------- */
export interface SlotCtx {
  events: CalEvent[];
  proposals: Proposal[];
  settings: Settings;
}
export function findSlots(
  ctx: SlotCtx,
  durMin: number,
  from: Date,
  to: Date,
  max = 5,
  opts: { perDay?: number; minHour?: number } = {},
): { start: Date; end: Date }[] {
  const out: { start: Date; end: Date }[] = [];
  const now = new Date();
  now.setMinutes(Math.ceil(now.getMinutes() / 15) * 15, 0, 0);
  const busy: [Date, Date][] = ctx.events
    .map((e) => [e.start, e.end] as [Date, Date])
    .concat(ctx.proposals.filter((p) => p.status === "pending" && p.kind !== "status").map((p) => [parseLocal(p.start), parseLocal(p.end)] as [Date, Date]));
  const { dayStart, dayEnd } = ctx.settings;
  for (let d = sod(from); d <= to && out.length < max; d = addD(d, 1)) {
    let t = new Date(d);
    t.setHours(opts.minHour ?? dayStart, 0, 0, 0);
    const end = new Date(d);
    end.setHours(dayEnd, 0, 0, 0);
    if (t < now) t = new Date(Math.max(t.getTime(), now.getTime()));
    let found = 0;
    while (t.getTime() + durMin * 60000 <= end.getTime() && out.length < max) {
      const e = new Date(t.getTime() + durMin * 60000);
      const clash = busy.find((b) => t < b[1] && e > b[0]);
      const bl = clash ? null : inBlock(t, e);
      if (clash || bl) {
        const until = clash ? clash[1] : bl!.end;
        t = new Date(Math.max(t.getTime() + 15 * 60000, until.getTime()));
        continue;
      }
      out.push({ start: new Date(t), end: e });
      found++;
      if (opts.perDay && found >= opts.perDay) break;
      t = new Date(e.getTime() + 60 * 60000);
    }
  }
  return out;
}

/** Pourquoi une proposition ne peut pas être validée telle quelle ("" = OK). */
export function proposalWarn(p: { start: string; end: string; kind?: string }, s: Settings): string {
  if (p.kind === "status") return "";
  const a = parseLocal(p.start);
  const b = parseLocal(p.end);
  if (!(b > a)) return "La fin doit être après le début.";
  const bl = inBlock(a, b);
  if (bl) return `Ça tombe pendant ${bl.label} (${fullDay(bl.start)} ${hm(bl.start)} → ${fullDay(bl.end)} ${hm(bl.end)}).`;
  if (a.getHours() < s.dayStart || b.getHours() + b.getMinutes() / 60 > s.dayEnd || a.toDateString() !== b.toDateString())
    return `Hors de ta plage ${s.dayStart}h–${s.dayEnd}h.`;
  return "";
}

/* ---------- mails ---------- */
export const mailDone = (m: Mail, st: Record<string, MailState>) => Boolean(st[m.id]?.task || st[m.id]?.replied);
export const sortMails = (list: Mail[], st: Record<string, MailState>) =>
  list.slice().sort((a, b) => Number(mailDone(a, st)) - Number(mailDone(b, st)) || CATORDER[a.cat] - CATORDER[b.cat] || b.date.getTime() - a.date.getTime());
export const prioMails = (mails: Mail[], st: Record<string, MailState>) => sortMails(mails.filter((m) => m.cat !== "hidden"), st);

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
/** Recherche simple par mots-clés (utilisée si l'IA ne répond pas). */
export function searchMailsLocal(mails: Mail[], q: string): string[] {
  const stop = ["les", "des", "sur", "mail", "mails", "une", "pour", "avec", "qui", "que"];
  const w = norm(q).split(/\W+/).filter((x) => x.length > 2 && !stop.includes(x));
  return mails
    .map((m) => {
      const h = norm(`${m.from} ${m.subject} ${m.sum} ${m.body} ${CAT[m.cat]}`);
      return [m.id, w.filter((x) => h.includes(x)).length] as const;
    })
    .filter((x) => x[1] > 0)
    .sort((a, b) => b[1] - a[1])
    .map((x) => x[0]);
}
export const mailIndex = (mails: Mail[]) =>
  mails.map((m) => ({ id: m.id, de: m.from, objet: m.subject, resume: m.sum, categorie: CAT[m.cat], date: localIso(m.date) }));

/* ---------- écoles ---------- */
export interface Deadline {
  days: number;
  date: Date;
  label: string;
  s: School;
  kind: "deadline" | "open";
}
export function schoolDeadlines(): Deadline[] {
  const t = sod(new Date());
  const out: Deadline[] = [];
  for (const s of SCHOOLS) {
    if (s.date_limite_iso) {
      const d = parseLocal(s.date_limite_iso);
      const n = Math.round((d.getTime() - t.getTime()) / 864e5);
      if (n >= 0) out.push({ days: n, date: d, label: `${shortSchool(s)} · dossier`, s, kind: "deadline" });
    }
    if (s.portes_ouvertes_iso) {
      const d = parseLocal(s.portes_ouvertes_iso);
      const n = Math.round((d.getTime() - t.getTime()) / 864e5);
      if (n >= 0) out.push({ days: n, date: d, label: `${shortSchool(s)} · séance d'info`, s, kind: "open" });
    }
  }
  return out.sort((a, b) => a.days - b.days);
}
export const scoreCol = (n: number) => (n >= 8 ? "var(--e)" : n >= 6 ? "var(--g)" : "var(--mute)");
export const chf = (n: number) => Number(n).toLocaleString("fr-CH");
export const fmtPrice = (s: School) =>
  s.prix_chf_an != null ? (s.format === "bachelor" || /an|year/i.test(s.duree || "") ? `≈ ${chf(s.prix_chf_an)} CHF/an` : `${chf(s.prix_chf_an)} CHF`) : NF;
export const overBudget = (s: School, set: Settings) => s.prix_chf_an != null && s.prix_chf_an > (Number(set.crit.budget) || 1e9);
export const safeUrl = (u?: string | null) => (u && /^https:\/\//.test(u) ? u : null);

/* ---------- récap « Ta journée » ---------- */
export function friydaySays(o: { today: CalEvent[]; mails: Mail[]; mailState: Record<string, MailState>; pending: number }) {
  const now = new Date();
  const late = prioMails(o.mails, o.mailState).filter((m) => !mailDone(m, o.mailState) && m.todo && now.getTime() - m.date.getTime() > 18 * 3600e3);
  const parts: string[] = [];
  parts.push(o.today.length ? `${o.today.length} rdv aujourd'hui.` : "Rien dans l'agenda aujourd'hui.");
  if (late.length) parts.push(late.length === 1 ? `Un mail traîne : ${late[0].from}. Fais-le maintenant.` : `${late.length} mails traînent. ${late[0].from} d'abord.`);
  if (o.pending) parts.push(`${o.pending} truc${o.pending > 1 ? "s" : ""} à valider.`);
  const bl = nextBlock(now);
  if (bl && bl.start > now && bl.start.getTime() - now.getTime() < 36 * 3600e3) parts.push(`${bl.label} ${dayLabel(bl.start)} à ${hm(bl.start)}. Rien de calé après.`);
  return parts.join(" ");
}

export const upcomingBlocks = (n = 4) => BLOCKS.filter((b) => b.end > new Date()).slice(0, n);
export const isPhysicalPlace = (loc?: string) => Boolean(loc && !/teams|en ligne|zoom|bureau|visio/i.test(loc));
