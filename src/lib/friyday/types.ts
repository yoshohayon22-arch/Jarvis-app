export type CalId = "google" | "mci" | "icloud";
export type MailCat = "mci" | "ecole" | "rdv" | "admin" | "hidden";

export interface CalEvent {
  id: string;
  title: string;
  cal: CalId;
  start: Date;
  end: Date;
  loc?: string;
  note?: string;
  sample?: boolean;
}

/** Événement créé après validation (stocké avec des heures locales "YYYY-MM-DDTHH:MM"). */
export interface StoredEvent {
  id: string;
  title: string;
  cal: CalId;
  start: string;
  end: string;
  loc?: string;
  note?: string;
  fromProposal?: string;
}

export interface Proposal {
  id: string;
  status: "pending" | "accepted" | "refused";
  kind?: "event" | "status";
  title: string;
  start: string;
  end: string;
  cal: CalId;
  why?: string;
  loc?: string;
  mailId?: string;
  schoolId?: string;
  newStatus?: AppStatus;
  createdAt: string;
}

export interface Mail {
  id: string;
  cat: MailCat;
  acc: "gmail" | "outlook";
  from: string;
  date: Date;
  subject: string;
  sum: string;
  todo: string;
  body: string;
  task?: { title: string; dur: number; cal: CalId };
  event?: { dayOfWeek: number; h: number; m: number; dur: number; title: string; cal: CalId };
  address?: string;
  replyTo?: string;
  schoolId?: string;
  statusHint?: AppStatus;
}

export interface MailState {
  task?: boolean;
  replied?: boolean;
  draft?: string | null;
  sent?: string;
}

export const APP_STATUSES = ["À envoyer", "Envoyée", "Réponse reçue", "Acceptée", "Refusée"] as const;
export type AppStatus = (typeof APP_STATUSES)[number];

export interface School {
  id: string;
  ecole: string;
  programme: string;
  pays: string;
  ville: string;
  format: string;
  domaine: string;
  langue: string;
  duree: string;
  prix: string;
  prix_chf_an: number | null;
  admission: string;
  stages: string;
  debouches: string;
  date_limite: string;
  date_limite_iso: string | null;
  portes_ouvertes: string;
  portes_ouvertes_iso: string | null;
  lien: string;
  sources: string[];
  verifie_le: string;
  note: number;
  raison_note: string;
}

export interface Block {
  start: Date;
  end: Date;
  label: string;
}

export interface Settings {
  home: { label: string; lat: number | null; lon: number | null };
  margin: number;
  dayStart: number;
  dayEnd: number;
  crit: { domaines: string; formats: string; pays: string; langues: string; budget: number; rentree: string };
}

export type ChatCard =
  | { type: "prop"; id: string }
  | { type: "mail"; id: string }
  | { type: "draft"; id: string }
  | { type: "school"; id: string }
  | { type: "slots"; slots: [string, string][] }
  | { type: "trip"; trip: TripResult; to: string; at: string }
  | { type: "links"; items: { title: string; url: string }[] };

export interface ChatMsg {
  role: "user" | "assistant";
  text: string;
  cards?: ChatCard[];
}

/* ---- trajets (transport.opendata.ch, normalisé côté serveur) ---- */
export interface TripStep {
  walk: boolean;
  minutes: number | null;
  line?: string;
  category?: string;
  direction?: string;
  from: string;
  to: string;
  dep?: string;
  arr?: string;
  platform?: string | null;
  stops?: number;
  path: [number, number][];
}
export interface TripResult {
  status: "ok" | "none" | "blocked" | "error";
  blockLabel?: string;
  blockEnd?: string;
  message?: string;
  dep?: string;
  arr?: string;
  arriveBy?: string;
  steps?: TripStep[];
}

export interface Departure {
  line: string;
  category: string;
  to: string;
  dep: string;
  delay: number | null;
}
export interface GeoHit {
  label: string;
  lat: number;
  lon: number;
}
