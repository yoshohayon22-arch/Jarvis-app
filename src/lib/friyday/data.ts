/**
 * Données de Friyday.
 * - Vraies : Chabbat / Yom Tov (Hebcal, Genève, jusqu'à fin 2027) et fiches écoles (sources officielles).
 * - Exemple : agenda et mails, jusqu'au branchement de Google / Outlook / iCloud (phases 5 et 6).
 */
import jewish from "./data/jewish.json";
import schoolsJson from "./data/schools.json";
import { addD, fullDay, MONTHS, parseLocal, sod } from "./time";
import type { Block, CalEvent, CalId, Mail, MailCat, School, Settings } from "./types";

export const CALS: Record<CalId, string> = { google: "Google Agenda", mci: "Outlook MCI", icloud: "iCloud" };
export const CAT: Record<MailCat, string> = { mci: "MCI Sport", ecole: "École", rdv: "Rdv & dates", admin: "Admin perso", hidden: "Masqué" };
export const CATORDER: Record<MailCat, number> = { mci: 0, ecole: 1, rdv: 2, admin: 3, hidden: 9 };

function cleanHolLabel(l: string) {
  if (l === "Chabbat") return l;
  const parts = l.split(" / ").map((x) => x.replace(/\s\d{4}$/, "").trim());
  return Array.from(new Set(parts)).join(" · ");
}
export const BLOCKS: Block[] = (jewish.blocks as [string, string, string][]).map((b) => ({
  start: parseLocal(b[0]),
  end: parseLocal(b[1]),
  label: cleanHolLabel(b[2]),
}));
export const inBlock = (a: Date, b: Date) => BLOCKS.find((x) => a < x.end && b > x.start) ?? null;
export const blocksBetween = (a: Date, b: Date) => BLOCKS.filter((x) => x.end > a && x.start < b);
export const nextBlock = (from: Date) => BLOCKS.find((x) => x.end > from) ?? null;

export const SCHOOLS = schoolsJson as School[];
export const NF = "non trouvé";
export const shortSchool = (s: School) => s.ecole.split(/\s[–-]\s|\s\(/)[0];

export const DEFAULT_SETTINGS: Settings = {
  home: { label: "", lat: null, lon: null },
  margin: 5,
  dayStart: 8,
  dayEnd: 22,
  crit: {
    domaines: "Sport + data/IA ; management du sport ; digital/IA ; journalisme sportif",
    formats: "Bachelor, certificat court, cours en ligne ; idéalement avec stages",
    pays: "Suisse et Israël en priorité ; Espagne ou ailleurs possible",
    langues: "Français ou anglais",
    budget: 10000,
    rentree: "Septembre 2027",
  },
};
export const HOME_FALLBACK = { label: "Eaux-Vives (adresse à saisir dans Réglages)", lat: 46.2009, lon: 6.1609 };

/* ---------- agenda d'exemple (relatif à aujourd'hui, jamais pendant Chabbat) ---------- */
function at(off: number, h: number, m = 0) {
  const d = addD(sod(new Date()), off);
  d.setHours(h, m, 0, 0);
  return d;
}
export function sampleEvents(): CalEvent[] {
  const E = (off: number, h: number, m: number, dur: number, title: string, cal: CalId, loc = "", note = ""): CalEvent => {
    const start = at(off, h, m);
    return { id: `s${off}-${h}-${m}`, title, cal, start, end: new Date(start.getTime() + dur * 60000), loc, note, sample: true };
  };
  const list: CalEvent[] = [];
  for (let off = -7; off <= 21; off++) {
    const wd = addD(sod(new Date()), off).getDay();
    if (wd >= 1 && wd <= 5) {
      if (wd === 1) list.push(E(off, 9, 30, 60, "Point hebdo MCI", "mci", "Teams"));
      if (wd === 2) list.push(E(off, 14, 0, 90, "Visite club partenaire", "mci", "Stade de Genève, Lancy"));
      if (wd === 3) list.push(E(off, 13, 0, 60, "Déjeuner", "google", "Plainpalais"));
      if (wd === 4) list.push(E(off, 9, 30, 30, "Call Clément Michon", "mci", "Teams"));
      if (wd === 5) list.push(E(off, 13, 0, 60, "Point hebdo MCI", "mci", "Bureau"));
      if (wd === 1 || wd === 3) list.push(E(off, 19, 0, 90, "Salle", "icloud", "Bains des Pâquis"));
      if (wd === 2) list.push(E(off, 17, 0, 90, "Foot", "icloud", "Centre sportif du Bout-du-Monde, Genève"));
    }
    if (wd === 0) list.push(E(off, 18, 30, 60, "Salle", "icloud", "Bains des Pâquis"));
  }
  list.push(E(0, 12, 30, 60, "Déjeuner avec Noam", "google", "Place du Molard, Genève"));
  list.push(E(1, 10, 0, 60, "Rdv conseiller banque", "google", "Rue du Rhône 50, Genève"));
  list.push(E(2, 16, 0, 60, "Webinaire portes ouvertes", "google", "En ligne"));
  return list.filter((e) => !inBlock(e.start, e.end)).sort((a, b) => a.start.getTime() - b.start.getTime());
}

/* ---------- mails d'exemple ---------- */
export function sampleMails(): Mail[] {
  const s1 = SCHOOLS[0];
  const s2 = SCHOOLS[1];
  const dl = addD(sod(new Date()), 12);
  const M = (id: string, cat: MailCat, acc: Mail["acc"], from: string, offH: number, subject: string, sum: string, todo: string, body: string, extra: Partial<Mail> = {}): Mail => ({
    id, cat, acc, from, date: new Date(Date.now() - offH * 3600e3), subject, sum, todo, body, ...extra,
  });
  return [
    M("m1", "mci", "outlook", "Clément Michon", 22, "Planning clubs — tes dispos ?", "Clément cale les visites clubs de la semaine prochaine. Il veut tes créneaux avant vendredi.", "Lui envoyer 2–3 créneaux. T'es en retard d'un jour.",
      "Salut,\n\nOn cale les visites clubs pour la semaine prochaine. Tu peux m'envoyer tes dispos (2-3 créneaux) d'ici vendredi ?\n\nMerci\nClément", { task: { title: "Répondre à Clément (créneaux clubs)", dur: 15, cal: "mci" }, replyTo: "Clément" }),
    M("m2", "mci", "outlook", "Club partenaire", 30, "Visuels saison : validation avant lundi", "Le club attend ta validation des visuels de la saison.", "Valider ou commenter les visuels avant lundi.",
      "Bonjour,\n\nVous trouverez les visuels pour la saison. Merci de nous faire un retour avant lundi.\n\nCordialement", { task: { title: "Valider les visuels du club", dur: 60, cal: "mci" } }),
    M("m3", "ecole", "gmail", `Admissions · ${shortSchool(s1)}`, 2, "Votre candidature : pièce manquante (exemple)", "Il manque ta lettre de motivation pour compléter le dossier.", `Envoyer la lettre de motivation avant le ${dl.getDate()} ${MONTHS[dl.getMonth()]}.`,
      `Bonjour,\n\nVotre dossier est incomplet : merci de nous transmettre votre lettre de motivation avant le ${fullDay(dl)}.\n\nService des admissions\n\n[Mail d'exemple généré pour le prototype]`, { task: { title: `Lettre de motivation · ${shortSchool(s1)}`, dur: 120, cal: "google" }, schoolId: s1.id, statusHint: "Réponse reçue" }),
    M("m4", "ecole", "gmail", shortSchool(s2), 50, "Séance d'information en ligne (exemple)", "Invitation à une séance d'info en ligne sur le programme.", "Décider si tu y vas. Je peux l'ajouter à l'agenda.",
      "Bonjour,\n\nNous organisons une séance d'information en ligne sur nos programmes. Inscription via notre site.\n\n[Mail d'exemple généré pour le prototype]", { task: { title: `Séance d'info · ${shortSchool(s2)}`, dur: 60, cal: "google" }, schoolId: s2.id }),
    M("m5", "rdv", "gmail", "Cabinet dentaire", 70, "Confirmation de votre rendez-vous lundi 10:00", "Rdv confirmé lundi à 10:00, Rue de la Terrassière 12.", "L'ajouter à l'agenda.",
      "Bonjour,\n\nNous vous confirmons votre rendez-vous lundi à 10h00.\nAdresse : Rue de la Terrassière 12, 1207 Genève.\n\nCabinet dentaire", { address: "Rue de la Terrassière 12, 1207 Genève", event: { dayOfWeek: 1, h: 10, m: 0, dur: 45, title: "Dentiste", cal: "icloud" } }),
    M("m6", "admin", "gmail", "Opérateur mobile", 96, "Votre facture de novembre : 59.90 CHF", "Facture de 59.90 CHF à payer avant le 20.", "Payer avant le 20.", "Bonjour,\n\nVotre facture de 59.90 CHF est disponible. Échéance : le 20 du mois.\n", { task: { title: "Payer facture mobile (59.90 CHF)", dur: 15, cal: "icloud" } }),
    M("m7", "admin", "gmail", "Assurance maladie", 120, "Décompte de prestations", "Nouveau décompte disponible. Rien à payer.", "Rien. Juste à archiver.", "Bonjour,\n\nUn nouveau décompte est disponible dans votre espace client.\n"),
    M("m8", "hidden", "gmail", "Newsletter sport", 5, "-30% ce week-end seulement", "Pub.", "", "Promo."),
    M("m9", "hidden", "outlook", "Webinar marketing", 26, "Les 10 tendances du sport business", "Newsletter.", "", "Newsletter."),
    M("m10", "hidden", "gmail", "Appli de running", 40, "Ton récap de la semaine", "Notification.", "", "Récap."),
  ];
}
