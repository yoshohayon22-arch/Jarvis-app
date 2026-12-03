"use client";
/** Actions côté navigateur qui appellent les routes serveur (/api/*) ou combinent plusieurs étapes. */
import { inBlock, SCHOOLS, shortSchool } from "./data";
import { findSlots, mailIndex, searchMailsLocal } from "./logic";
import { allEvents, allMails, getState, home, propose, setMailState, toast } from "./store";
import { addD, fullDay, hm, parseLocal, sod, ymd } from "./time";
import type { Departure, GeoHit, Mail, Proposal, School, TripResult } from "./types";

export async function post<T>(path: string, body: unknown): Promise<{ ok: boolean; status: number; data: T | null }> {
  try {
    const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    let data: T | null = null;
    try {
      data = (await r.json()) as T;
    } catch {
      data = null;
    }
    return { ok: r.ok, status: r.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

export const slotCtx = () => {
  const s = getState();
  return { events: allEvents(s), proposals: s.proposals, settings: s.settings };
};
export const freeSlots = (dur: number, from: Date, to: Date, max = 4, opts: { perDay?: number } = {}) => findSlots(slotCtx(), dur, from, to, max, opts);

/* ---------- trajets ---------- */
export async function planTrip(to: string, rdv: Date, fromText?: string): Promise<TripResult> {
  const s = getState();
  const target = new Date(rdv.getTime() - (Number(s.settings.margin) || 0) * 60000);
  const bl = inBlock(new Date(target.getTime() - 90 * 60000), target);
  if (bl) return { status: "blocked", blockLabel: bl.label, blockEnd: bl.end.toISOString() };
  const h = home(s);
  const from = fromText?.trim() || `${h.lat.toFixed(5)},${h.lon.toFixed(5)}`;
  const r = await post<TripResult>("/api/transport", { action: "trip", from, to: to.trim(), date: ymd(target), time: hm(target), targetMs: target.getTime() });
  if (r.data && "status" in r.data) return { ...r.data, arriveBy: rdv.toISOString() };
  return { status: "error", message: r.status === 401 ? "Session expirée : reconnecte-toi." : "Les horaires TPG ne répondent pas. Réessaie dans un instant." };
}
export async function departures(station?: string): Promise<{ station: string; rows: Departure[] } | null> {
  const h = home();
  const r = await post<{ station: string; rows: Departure[] }>("/api/transport", { action: "departures", station: station?.trim() || undefined, lat: h.lat, lon: h.lon });
  return r.ok && r.data ? r.data : null;
}
export async function geocode(q: string): Promise<GeoHit[] | null> {
  const r = await post<{ results: GeoHit[] }>("/api/geocode", { q });
  return r.ok && r.data ? r.data.results : null;
}

/* ---------- mails ---------- */
export async function makeDraft(m: Mail, want: string): Promise<string> {
  const r = await post<{ text?: string }>("/api/ai", { task: "draft", from: m.from, body: m.body, want });
  let text = (r.ok && r.data?.text) || "";
  if (!text) {
    const hi = /^(salut|hello|coucou)/i.test(m.body) ? `Salut ${m.replyTo ?? ""},`.replace(" ,", ",") : "Bonjour,";
    text = `${hi}\n\n${want.charAt(0).toUpperCase()}${want.slice(1)}${/[.!?]$/.test(want) ? "" : "."}\n\nYosh`;
  }
  setMailState(m.id, { draft: text });
  return text;
}
export async function searchMails(q: string): Promise<string[]> {
  const mails = allMails();
  const r = await post<{ ids?: string[] }>("/api/ai", { task: "search", q, index: mailIndex(mails) });
  if (r.ok && Array.isArray(r.data?.ids)) return r.data.ids.filter((id) => mails.some((m) => m.id === id));
  return searchMailsLocal(mails, q);
}

export function proposeFromMail(m: Mail): Proposal | null {
  if (m.event) {
    let d = sod(new Date());
    for (let i = 1; i < 8; i++) {
      const x = addD(d, i);
      if (x.getDay() === m.event.dayOfWeek) {
        d = x;
        break;
      }
    }
    const a = new Date(d);
    a.setHours(m.event.h, m.event.m, 0, 0);
    return propose({ title: m.event.title, start: a, end: new Date(a.getTime() + m.event.dur * 60000), cal: m.event.cal, loc: m.address ?? "", mailId: m.id, why: `tiré du mail « ${m.subject} »` });
  }
  const t = m.task ?? { title: m.subject, dur: 30, cal: "google" as const };
  const slot = freeSlots(t.dur, new Date(), addD(new Date(), 21), 1)[0];
  if (!slot) {
    toast("Aucun créneau libre dans les 3 semaines.");
    return null;
  }
  return propose({ title: t.title, start: slot.start, end: slot.end, cal: t.cal, mailId: m.id, why: "premier créneau libre" });
}

/* ---------- écoles ---------- */
export function proposeSchool(s: School, kind: "prep" | "deadline" | "open"): Proposal | null {
  if (kind === "open") {
    if (!s.portes_ouvertes_iso) {
      toast("Date de séance d'info : non trouvée.");
      return null;
    }
    const d = parseLocal(s.portes_ouvertes_iso);
    d.setHours(10, 0, 0, 0);
    const p = propose({ title: `Séance d'info · ${shortSchool(s)}`, start: d, end: new Date(d.getTime() + 2 * 3600e3), cal: "google", schoolId: s.id, why: "heure exacte : non trouvée, vérifie sur le site" });
    toast("Proposé, à valider (heure à confirmer).");
    return p;
  }
  const lim = s.date_limite_iso ? parseLocal(s.date_limite_iso) : addD(new Date(), 30);
  const days = Math.max(7, Math.min(21, Math.round((lim.getTime() - Date.now()) / 864e5) - 3));
  const sl = freeSlots(120, new Date(), addD(new Date(), days), 1, { perDay: 1 })[0];
  if (!sl) {
    toast("Pas de créneau libre de 2h avant la date limite.");
    return null;
  }
  const p = propose({ title: `Dossier ${shortSchool(s)}`, start: sl.start, end: sl.end, cal: "google", schoolId: s.id, why: s.date_limite_iso ? `date limite ${fullDay(lim)}` : "préparation" });
  toast(`Proposé : ${p.title} · ${fullDay(sl.start)} ${hm(sl.start)}. À valider.`);
  return p;
}
export const schoolById = (id?: string) => SCHOOLS.find((s) => s.id === id);
