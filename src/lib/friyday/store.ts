"use client";
/**
 * État de Friyday côté navigateur.
 * - Gardé en mémoire + localStorage (marche hors ligne et sans Supabase).
 * - Synchronisé avec la table Supabase `friyday_state` (protégée par RLS) quand Supabase est configuré,
 *   pour retrouver les mêmes propositions / suivis sur l'iPad et le téléphone.
 * Règle d'or : rien n'est « créé » sans passer par une proposition que Yosh valide.
 */
import { useSyncExternalStore, type ReactNode } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { CALS, DEFAULT_SETTINGS, HOME_FALLBACK, sampleEvents, sampleMails } from "./data";
import { proposalWarn, storedToEvent } from "./logic";
import { localIso, uid, ymd } from "./time";
import type { AppStatus, CalEvent, CalId, ChatMsg, Mail, MailState, Proposal, Settings, StoredEvent } from "./types";

export interface FState {
  settings: Settings;
  proposals: Proposal[];
  created: StoredEvent[];
  mailState: Record<string, MailState>;
  apps: Record<string, AppStatus>;
  chat: ChatMsg[];
}
const KEYS = ["settings", "proposals", "created", "mailState", "apps", "chat"] as const;
const PREFIX = "friyday:";

const EMPTY: FState = { settings: DEFAULT_SETTINGS, proposals: [], created: [], mailState: {}, apps: {}, chat: [] };
let state: FState = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function readLocal<T>(k: string, def: T): T {
  try {
    const v = localStorage.getItem(PREFIX + k);
    return v == null ? def : (JSON.parse(v) as T);
  } catch {
    return def;
  }
}
function writeLocal(k: string, v: unknown) {
  try {
    localStorage.setItem(PREFIX + k, JSON.stringify(v));
  } catch {
    /* stockage plein ou bloqué : on continue en mémoire */
  }
}
function mergeSettings(s: Partial<Settings> | undefined): Settings {
  return { ...DEFAULT_SETTINGS, ...(s ?? {}), home: { ...DEFAULT_SETTINGS.home, ...(s?.home ?? {}) }, crit: { ...DEFAULT_SETTINGS.crit, ...(s?.crit ?? {}) } };
}
function hydrate(d: Partial<FState>): FState {
  return {
    settings: mergeSettings(d.settings),
    proposals: Array.isArray(d.proposals) ? d.proposals : [],
    created: Array.isArray(d.created) ? d.created : [],
    mailState: d.mailState && typeof d.mailState === "object" ? d.mailState : {},
    apps: d.apps && typeof d.apps === "object" ? d.apps : {},
    chat: Array.isArray(d.chat) ? d.chat : [],
  };
}

export function ensureLoaded() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  const d: Partial<FState> = {};
  for (const k of KEYS) (d as Record<string, unknown>)[k] = readLocal(k, undefined);
  state = hydrate(d);
  void pullRemote();
}

export const getState = () => state;
export function setState(fn: (s: FState) => Partial<FState>) {
  const patch = fn(state);
  state = { ...state, ...patch };
  for (const k of Object.keys(patch)) writeLocal(k, k === "chat" ? state.chat.slice(-60) : state[k as keyof FState]);
  writeLocal("updatedAt", Date.now());
  listeners.forEach((l) => l());
  schedulePush();
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export function useFriyday(): FState {
  return useSyncExternalStore(subscribe, getState, () => EMPTY);
}

/* ---------- synchro Supabase (si configuré) ---------- */
export type SyncStatus = "local" | "sync" | "ok" | "error";
let syncStatus: SyncStatus = "local";
const syncListeners = new Set<() => void>();
const setSync = (s: SyncStatus) => {
  syncStatus = s;
  syncListeners.forEach((l) => l());
};
export const useSyncStatus = () =>
  useSyncExternalStore(
    (l) => {
      syncListeners.add(l);
      return () => syncListeners.delete(l);
    },
    () => syncStatus,
    () => "local" as SyncStatus,
  );

let userId: string | null = null;
async function pullRemote() {
  const client = getSupabaseBrowserClient();
  if (!client) return;
  try {
    setSync("sync");
    const sb = await client;
    const { data: u } = await sb.auth.getUser();
    userId = u.user?.id ?? null;
    if (!userId) return setSync("local");
    const { data, error } = await sb.from("friyday_state").select("data, updated_at").eq("user_id", userId).maybeSingle();
    if (error) throw error;
    const localAt = readLocal<number>("updatedAt", 0);
    const remoteAt = data?.updated_at ? Date.parse(data.updated_at) : 0;
    if (data?.data && remoteAt > localAt) {
      state = hydrate(data.data as Partial<FState>);
      for (const k of KEYS) writeLocal(k, state[k]);
      writeLocal("updatedAt", remoteAt);
      listeners.forEach((l) => l());
      setSync("ok");
    } else {
      await pushRemote();
    }
  } catch {
    setSync("error");
  }
}
let pushTimer: ReturnType<typeof setTimeout> | null = null;
function schedulePush() {
  if (!userId) return;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void pushRemote(), 1500);
}
async function pushRemote() {
  const client = getSupabaseBrowserClient();
  if (!client || !userId) return;
  try {
    setSync("sync");
    const sb = await client;
    const data = { ...state, chat: state.chat.slice(-60) };
    const { error } = await sb.from("friyday_state").upsert({ user_id: userId, data, updated_at: new Date().toISOString() });
    if (error) throw error;
    setSync("ok");
  } catch {
    setSync("error");
  }
}

/* ---------- interface : toast + fenêtre modale ---------- */
interface UI {
  toast: { msg: string; key: number } | null;
  modal: { render: () => ReactNode; wide?: boolean } | null;
  chatOpen: boolean;
  chatBusy: boolean;
}
let ui: UI = { toast: null, modal: null, chatOpen: false, chatBusy: false };
const uiListeners = new Set<() => void>();
const setUI = (p: Partial<UI>) => {
  ui = { ...ui, ...p };
  uiListeners.forEach((l) => l());
};
const SERVER_UI: UI = { toast: null, modal: null, chatOpen: false, chatBusy: false };
export const useUI = () =>
  useSyncExternalStore(
    (l) => {
      uiListeners.add(l);
      return () => uiListeners.delete(l);
    },
    () => ui,
    () => SERVER_UI,
  );
let toastTimer: ReturnType<typeof setTimeout> | null = null;
export function toast(msg: string, ms = 3200) {
  setUI({ toast: { msg, key: Date.now() } });
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => setUI({ toast: null }), ms);
}
export const openModal = (render: () => ReactNode, wide = false) => setUI({ modal: { render, wide } });
export const closeModal = () => setUI({ modal: null });
export const setChatOpen = (o: boolean) => setUI({ chatOpen: o });
export const isChatOpen = () => ui.chatOpen;
export const setChatBusy = (b: boolean) => setUI({ chatBusy: b });
export const isChatBusy = () => ui.chatBusy;

/* ---------- données (exemple tant que Google / Outlook / iCloud ne sont pas branchés) ---------- */
let sampleDay = "";
let sampleEv: CalEvent[] = [];
export function allEvents(s: FState = state): CalEvent[] {
  const day = ymd(new Date());
  if (day !== sampleDay) {
    sampleEv = sampleEvents();
    sampleDay = day;
  }
  return sampleEv.concat(s.created.map(storedToEvent)).sort((a, b) => a.start.getTime() - b.start.getTime());
}
export const eventsBetween = (a: Date, b: Date, s: FState = state) => allEvents(s).filter((e) => e.end > a && e.start < b);
let mailsCache: Mail[] | null = null;
export const allMails = () => (mailsCache ??= sampleMails());
export const home = (s: FState = state) => (s.settings.home.lat != null && s.settings.home.lon != null ? (s.settings.home as { label: string; lat: number; lon: number }) : HOME_FALLBACK);
export const appStatus = (id: string, s: FState = state): AppStatus => s.apps[id] ?? "À envoyer";

/* ---------- propositions : rien n'est écrit sans clic ---------- */
export interface ProposalInput {
  title: string;
  start: Date | string;
  end: Date | string;
  cal?: CalId;
  why?: string;
  loc?: string;
  mailId?: string;
  schoolId?: string;
  kind?: "event" | "status";
  newStatus?: AppStatus;
}
export function propose(p: ProposalInput): Proposal {
  const pr: Proposal = {
    id: `p${uid()}`,
    status: "pending",
    kind: p.kind ?? "event",
    title: p.title,
    start: p.start instanceof Date ? localIso(p.start) : p.start,
    end: p.end instanceof Date ? localIso(p.end) : p.end,
    cal: p.cal ?? "google",
    why: p.why,
    loc: p.loc,
    mailId: p.mailId,
    schoolId: p.schoolId,
    newStatus: p.newStatus,
    createdAt: localIso(new Date()),
  };
  setState((s) => ({ proposals: [...s.proposals, pr] }));
  return pr;
}
export function updateProposal(id: string, patch: Partial<Proposal>) {
  setState((s) => ({ proposals: s.proposals.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
}
/** Validation par Yosh. Renvoie un message d'erreur si le créneau n'est pas valable. */
export function acceptProposal(id: string): string | null {
  const p = state.proposals.find((x) => x.id === id);
  if (!p || p.status !== "pending") return null;
  const w = proposalWarn(p, state.settings);
  if (w) {
    toast(`${w} Modifie le créneau.`);
    return w;
  }
  setState((s) => {
    const proposals = s.proposals.map((x) => (x.id === id ? { ...x, status: "accepted" as const } : x));
    const out: Partial<FState> = { proposals };
    if (p.kind === "status" && p.schoolId && p.newStatus) out.apps = { ...s.apps, [p.schoolId]: p.newStatus };
    else out.created = [...s.created, { id: `c${uid()}`, title: p.title, cal: p.cal, start: p.start, end: p.end, loc: p.loc ?? "", fromProposal: p.id }];
    if (p.mailId) out.mailState = { ...s.mailState, [p.mailId]: { ...s.mailState[p.mailId], task: true } };
    return out;
  });
  toast(p.kind === "status" ? `Suivi mis à jour : ${p.newStatus}` : `Ajouté à ${CALS[p.cal]} (dans Friyday pour l'instant : la synchro avec tes agendas arrive en phase 5).`, 4200);
  return null;
}
export function refuseProposal(id: string) {
  setState((s) => ({ proposals: s.proposals.map((p) => (p.id === id ? { ...p, status: "refused" as const } : p)) }));
  toast("Refusé. Je ne le reproposerai pas.");
}

export function setMailState(id: string, patch: Partial<MailState>) {
  setState((s) => ({ mailState: { ...s.mailState, [id]: { ...s.mailState[id], ...patch } } }));
}
export function setSettings(patch: Partial<Settings>) {
  setState((s) => ({ settings: mergeSettings({ ...s.settings, ...patch }) }));
}
export function setChat(chat: ChatMsg[]) {
  setState(() => ({ chat }));
}
export function resetAll() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIX))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    /* rien */
  }
  setState(() => ({ ...EMPTY }));
}

/** Intentions de navigation (ex. « Comment j'y vais ? » depuis l'accueil → onglet Carte pré-rempli). */
export const intent: { trip?: { to: string; at?: string }; mail?: string; draftFor?: string } = {};
