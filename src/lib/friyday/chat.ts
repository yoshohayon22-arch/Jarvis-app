"use client";
/**
 * Moteur du chat. Boucle : /api/chat (un appel Claude) → si Claude demande des outils,
 * on les exécute ICI (dans le navigateur) → on renvoie les résultats → etc.
 * Dans un même tour, l'historique n'est jamais modifié (on ajoute seulement à la fin).
 * Les tours précédents sont renvoyés en texte simple.
 * Sans clé API (ou en panne), un mode simple répond aux demandes courantes.
 */
import { BLOCKS, CAT, CALS, nextBlock, NF, SCHOOLS } from "./data";
import { freeSlots, makeDraft, planTrip, post, proposeFromMail, proposeSchool } from "./actions";
import { mailDone, prioMails, proposalWarn } from "./logic";
import { allMails, appStatus, eventsBetween, getState, propose, setChat, setChatBusy, setChatOpen, isChatBusy } from "./store";
import { addD, cap, dayLabel, DAYS, durTxt, fullDay, hm, localIso, parseLocal, sod } from "./time";
import { explainTrip } from "./trip";
import type { ChatCard, ChatMsg } from "./types";

type Block = { type: string; [k: string]: unknown };
type ApiMsg = { role: "user" | "assistant"; content: string | Block[] };

const slimEv = (e: { id: string; title: string; cal: keyof typeof CALS; start: Date; end: Date; loc?: string }) => ({
  id: e.id,
  titre: e.title,
  calendrier: CALS[e.cal],
  debut: localIso(e.start),
  fin: localIso(e.end),
  lieu: e.loc ?? "",
});

async function runTool(name: string, i: Record<string, unknown>, cards: ChatCard[]): Promise<unknown> {
  const st = getState();
  const mails = allMails();
  const str = (k: string) => (typeof i[k] === "string" ? (i[k] as string) : "");
  switch (name) {
    case "get_events":
      return eventsBetween(parseLocal(str("from")), parseLocal(str("to"))).map(slimEv);
    case "get_shabbat_and_holidays":
      return BLOCKS.filter((b) => b.end > new Date())
        .slice(0, 4)
        .map((b) => ({ nom: b.label, debut: localIso(b.start), fin: localIso(b.end) }));
    case "find_slots": {
      const f = str("from") ? parseLocal(str("from")) : new Date();
      const sl = freeSlots(Number(i.duration_min) || 60, f, addD(f, Number(i.days) || 7), Number(i.max) || 4, { perDay: 1 });
      if (sl.length) cards.push({ type: "slots", slots: sl.map((s) => [localIso(s.start), localIso(s.end)]) });
      return sl.map((s) => ({ debut: localIso(s.start), fin: localIso(s.end) }));
    }
    case "propose_event": {
      const p = { title: str("title"), start: str("start"), end: str("end") };
      const w = proposalWarn(p, st.settings);
      if (w) throw new Error(`${w} Choisis un autre créneau avec find_slots.`);
      const cal = (["google", "mci", "icloud"] as const).find((c) => c === i.calendar) ?? "google";
      const pr = propose({ ...p, cal, why: str("why"), loc: str("location") });
      cards.push({ type: "prop", id: pr.id });
      return { ok: true, id: pr.id, note: "carte affichée, en attente de validation par Yosh" };
    }
    case "list_mails": {
      const c = str("category");
      return mails
        .filter((m) => (!c || c === "all" ? m.cat !== "hidden" : m.cat === c))
        .map((m) => ({ id: m.id, de: m.from, compte: m.acc === "outlook" ? "Outlook MCI" : "Gmail", categorie: CAT[m.cat], objet: m.subject, resume: m.sum, a_faire: m.todo, traite: mailDone(m, st.mailState), date: localIso(m.date) }));
    }
    case "show_mails":
      (Array.isArray(i.ids) ? i.ids : []).forEach((id) => mails.some((m) => m.id === id) && cards.push({ type: "mail", id: String(id) }));
      return { ok: true };
    case "get_mail": {
      const m = mails.find((x) => x.id === str("id"));
      if (!m) throw new Error("mail inconnu");
      return { de: m.from, objet: m.subject, corps: m.body, adresse: m.address ?? "" };
    }
    case "propose_task_from_mail": {
      const m = mails.find((x) => x.id === str("id"));
      if (!m) throw new Error("mail inconnu");
      const p = proposeFromMail(m);
      if (!p) return { ok: false, raison: "aucun créneau libre" };
      cards.push({ type: "prop", id: p.id });
      return { ok: true, titre: p.title, debut: p.start };
    }
    case "draft_reply": {
      const m = mails.find((x) => x.id === str("id"));
      if (!m) throw new Error("mail inconnu");
      const t = await makeDraft(m, str("what_to_say"));
      cards.push({ type: "draft", id: m.id });
      return { brouillon: t, note: "affiché à Yosh, il relit et envoie lui-même" };
    }
    case "plan_trip": {
      const at = parseLocal(str("arrive_at"));
      const r = await planTrip(str("destination"), at);
      cards.push({ type: "trip", trip: r, to: str("destination"), at: localIso(at) });
      if (r.status === "ok") {
        const x = explainTrip(r, at);
        return { resume: x.head, etapes: x.lines };
      }
      if (r.status === "blocked") return { bloque: r.blockLabel };
      return { trouve: false, message: r.message ?? "pas de trajet tram/bus trouvé" };
    }
    case "list_schools":
      return SCHOOLS.map((s) => ({
        id: s.id,
        ecole: s.ecole,
        programme: s.programme,
        pays: s.pays,
        format: s.format,
        langue: s.langue,
        prix: s.prix,
        chf: s.prix_chf_an ?? NF,
        date_limite: s.date_limite,
        portes_ouvertes: s.portes_ouvertes,
        stages: s.stages,
        note: s.note,
        raison: s.raison_note,
        suivi: appStatus(s.id, st),
        source: s.lien,
        verifie_le: s.verifie_le,
      }));
    case "show_schools":
      (Array.isArray(i.ids) ? i.ids : []).forEach((id) => SCHOOLS.some((s) => s.id === id) && cards.push({ type: "school", id: String(id) }));
      return { ok: true };
    case "propose_school_date": {
      const s = SCHOOLS.find((x) => x.id === str("id"));
      if (!s) throw new Error("école inconnue");
      const p = proposeSchool(s, i.kind === "open" ? "open" : "deadline");
      if (p) cards.push({ type: "prop", id: p.id });
      return { ok: Boolean(p) };
    }
    default:
      throw new Error("outil inconnu");
  }
}

const contextNow = () => {
  const n = new Date();
  const s = getState().settings;
  return { now: `${fullDay(n)} ${n.getFullYear()} ${hm(n)}`, dayStart: s.dayStart, dayEnd: s.dayEnd };
};

function historyAsText(chat: ChatMsg[]): ApiMsg[] {
  const h: ApiMsg[] = chat.slice(-12).map((m) => ({ role: m.role, content: m.text || (m.cards?.length ? "[cartes affichées]" : "…") }));
  while (h.length && h[0].role !== "user") h.shift();
  // Deux messages du même rôle à la suite : on fusionne.
  const out: ApiMsg[] = [];
  for (const m of h) {
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.content = `${last.content as string}\n\n${m.content as string}`;
    else out.push({ ...m });
  }
  return out;
}

export async function ask(text: string) {
  text = text.trim();
  if (!text || isChatBusy()) return;
  setChatBusy(true);
  setChatOpen(true);
  const prev = getState().chat;
  const msg: ChatMsg = { role: "assistant", text: "", cards: [] };
  const flush = () => setChat([...prev, { role: "user", text }, { ...msg, cards: [...(msg.cards ?? [])] }]);
  flush();

  const turn: ApiMsg[] = [...historyAsText(prev), { role: "user", content: text }];
  // historyAsText peut finir par un message user (si le dernier tour a échoué) : on fusionne.
  if (turn.length >= 2 && turn[turn.length - 2].role === "user") {
    const u = turn.splice(turn.length - 2, 2);
    turn.push({ role: "user", content: `${u[0].content as string}\n\n${text}` });
  }

  try {
    const texts: string[] = [];
    for (let step = 0; step < 10; step++) {
      const r = await post<{ content?: Block[]; stop_reason?: string; error?: string }>("/api/chat", { messages: turn, context: contextNow() });
      if (!r.ok || !r.data?.content) {
        const err = r.data?.error;
        if (step === 0 && (err === "no_key" || err === "config" || r.status === 503)) {
          localAnswer(text, msg, "L'IA n'est pas encore branchée (clé Anthropic à ajouter dans Vercel).");
        } else if (err === "rate_limited") {
          msg.text = [msg.text, "Trop de demandes d'un coup. Réessaie dans une minute."].filter(Boolean).join("\n\n");
        } else if (r.status === 401) {
          msg.text = "Ta session a expiré. Recharge la page et reconnecte-toi.";
        } else {
          msg.text = [msg.text, "Petit bug de mon côté. Réessaie."].filter(Boolean).join("\n\n");
        }
        break;
      }
      const content = r.data.content;
      if (r.data.stop_reason === "refusal") {
        msg.text = "Je ne peux pas t'aider sur ce coup-là. Reformule autrement ?";
        break;
      }
      const t = content.filter((b) => b.type === "text").map((b) => String(b.text ?? "")).join("").trim();
      if (t) texts.push(t);
      msg.text = texts.join("\n\n");
      // Liens trouvés par la recherche web.
      for (const b of content) {
        if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
          const items = (b.content as { type: string; url?: string; title?: string }[])
            .filter((x) => x.type === "web_search_result" && x.url)
            .slice(0, 5)
            .map((x) => ({ title: x.title ?? x.url!, url: x.url! }));
          if (items.length) msg.cards!.push({ type: "links", items });
        }
      }
      flush();
      turn.push({ role: "assistant", content });
      if (r.data.stop_reason === "pause_turn") continue;
      const uses = content.filter((b) => b.type === "tool_use");
      if (r.data.stop_reason !== "tool_use" || !uses.length) break;
      const results: Block[] = [];
      for (const u of uses) {
        try {
          const out = await runTool(String(u.name), (u.input as Record<string, unknown>) ?? {}, msg.cards!);
          results.push({ type: "tool_result", tool_use_id: u.id, content: JSON.stringify(out) });
        } catch (e) {
          results.push({ type: "tool_result", tool_use_id: u.id, content: (e as Error).message || "erreur", is_error: true });
        }
      }
      flush();
      turn.push({ role: "user", content: results });
    }
    if (!msg.text && !msg.cards?.length) msg.text = "…";
  } catch {
    msg.text = msg.text || "Petit bug de mon côté. Réessaie.";
  } finally {
    flush();
    setChatBusy(false);
  }
}

/** Mode simple (sans IA) : comprend les demandes courantes. */
function localAnswer(text: string, msg: ChatMsg, why: string) {
  const q = text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const now = new Date();
  const st = getState();
  const cards = msg.cards!;
  const m = q.match(/(\d+(?:[.,]\d+)?)\s*(h|heures?|min)/);
  if (m && /trouve|cale|libre|creneau|bloque/.test(q)) {
    const dur = /min/.test(m[2]) ? Number(m[1]) : Math.round(parseFloat(m[1].replace(",", ".")) * 60);
    const nextWeek = /semaine prochaine/.test(q);
    const days = /mois/.test(q) ? 30 : nextWeek ? 14 : 7;
    const sl = freeSlots(dur, nextWeek ? addD(now, 7 - ((now.getDay() + 6) % 7)) : now, addD(now, days), 3, { perDay: 1 });
    if (!sl.length) {
      msg.text = "Rien de libre sur cette période.";
      return;
    }
    const title = ((text.match(/pour (.+)$/i) ?? [])[1] ?? "Bloc de travail").replace(/^(le|la|les|l')\s*/i, "");
    const p = propose({ title: cap(title), start: sl[0].start, end: sl[0].end, cal: "google", why: "premier créneau libre" });
    msg.text = `Premier créneau libre de ${durTxt(dur)} : ${fullDay(sl[0].start)} à ${hm(sl[0].start)}.${sl.length > 1 ? ` Autres options : ${sl.slice(1).map((s) => `${DAYS[s.start.getDay()]} ${hm(s.start)}`).join(", ")}.` : ""}`;
    cards.push({ type: "prop", id: p.id });
    return;
  }
  if (/chabbat|shabbat|fete|kippour|pessah|hanouk|souccot|pourim/.test(q)) {
    const b = nextBlock(now);
    msg.text = b ? `${b.label} : ${fullDay(b.start)} ${hm(b.start)} → ${fullDay(b.end)} ${hm(b.end)}. Agenda bloqué.` : "Pas de données.";
    return;
  }
  if (/mail|clement|mci/.test(q)) {
    const l = prioMails(allMails(), st.mailState).filter((x) => !mailDone(x, st.mailState)).slice(0, 3);
    msg.text = l.length ? `Les ${l.length} à traiter en premier :` : "Rien d'urgent.";
    l.forEach((x) => cards.push({ type: "mail", id: x.id }));
    return;
  }
  if (/ecole|bachelor|candidature|universit/.test(q)) {
    msg.text = "Le top 3 selon tes critères :";
    SCHOOLS.slice()
      .sort((a, b) => b.note - a.note)
      .slice(0, 3)
      .forEach((s) => cards.push({ type: "school", id: s.id }));
    return;
  }
  if (/j.y vais|trajet|aller a|tram|bus/.test(q)) {
    msg.text = "Ouvre l'onglet Carte, tape l'adresse et l'heure du rdv : je calcule avec les horaires TPG en direct.";
    return;
  }
  if (/agenda|aujourd|demain|journee/.test(q)) {
    const d = /demain/.test(q) ? addD(sod(now), 1) : sod(now);
    const ev = eventsBetween(d, addD(d, 1));
    msg.text = ev.length ? `${cap(dayLabel(d))} : ${ev.map((e) => `${hm(e.start)} ${e.title}`).join(" · ")}` : `Rien de prévu ${dayLabel(d)}.`;
    return;
  }
  msg.text = `${why} En attendant, je comprends les demandes simples : « trouve-moi 2h cette semaine pour X », « mes mails », « Chabbat », « écoles », « agenda demain ».`;
}
