"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CAT, SCHOOLS } from "@/lib/friyday/data";
import { makeDraft, proposeFromMail, searchMails } from "@/lib/friyday/actions";
import { mailDone, sortMails } from "@/lib/friyday/logic";
import { allMails, closeModal, intent, openModal, propose, setMailState, toast, useFriyday } from "@/lib/friyday/store";
import { dayLabel, DAYS, fullDay, hm, localIso, parseLocal, sameDay } from "@/lib/friyday/time";
import type { Mail, MailCat } from "@/lib/friyday/types";
import { editProposal, goTrip } from "./ui";

/* ---------- brouillon : rien ne part sans clic sur Envoyer ---------- */
export function DraftBox({ m }: { m: Mail }) {
  const st = useFriyday();
  const text = st.mailState[m.id]?.draft ?? "";
  return (
    <div className="card" style={{ border: "2px solid var(--ink)" }}>
      <span className="k">BROUILLON · RELIS AVANT D&apos;ENVOYER</span>
      <label className="sr" htmlFor={`dt-${m.id}`}>
        Brouillon
      </label>
      <textarea className="f" id={`dt-${m.id}`} value={text} onChange={(e) => setMailState(m.id, { draft: e.target.value })} />
      <div className="row">
        <button
          className="btn ok"
          onClick={() => {
            setMailState(m.id, { replied: true, draft: null, sent: text });
            toast("Envoi simulé : tant que Gmail / Outlook ne sont pas branchés (phase 6), rien ne part vraiment.", 4500);
          }}
        >
          Envoyer
        </button>
        <button className="btn" onClick={() => askDraft(m)}>
          Réécrire
        </button>
        <button className="btn ghost" onClick={() => setMailState(m.id, { draft: null })}>
          Annuler
        </button>
      </div>
    </div>
  );
}

function AskDraft({ m }: { m: Mail }) {
  const [want, setWant] = useState("");
  const go = () => {
    const w = want.trim();
    if (!w) return;
    closeModal();
    setMailState(m.id, { draft: null });
    toast("Friyday rédige…", 8000);
    void makeDraft(m, w).then(() => toast("Brouillon prêt. Relis-le avant d'envoyer."));
  };
  return (
    <>
      <h2 className="sg" style={{ margin: 0 }}>
        Répondre à {m.from}
      </h2>
      <label className="l" htmlFor="dq">
        Tu veux dire quoi ?
      </label>
      <input className="f" id="dq" placeholder="ex. je suis dispo jeudi matin" value={want} onChange={(e) => setWant(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} />
      <div className="row">
        <button className="btn ok" onClick={go}>
          Rédiger
        </button>
        <button className="btn" onClick={closeModal}>
          Annuler
        </button>
      </div>
    </>
  );
}
export const askDraft = (m: Mail) => openModal(() => <AskDraft m={m} />);

function Detail({ m }: { m: Mail }) {
  const st = useFriyday();
  const router = useRouter();
  const ms = st.mailState[m.id] ?? {};
  const sch = m.schoolId ? SCHOOLS.find((s) => s.id === m.schoolId) : undefined;
  return (
    <>
      <div className="row">
        <span className={`pill p-${m.cat}`}>{CAT[m.cat]}</span>
        <span className="small muted" style={{ fontWeight: 700 }}>
          {m.from} · {m.acc === "outlook" ? "Outlook MCI" : "Gmail"} · {dayLabel(m.date)} {hm(m.date)}
        </span>
        {mailDone(m, st.mailState) && <span className="pill p-ecole">Traité</span>}
      </div>
      <h2 className="sg" style={{ margin: 0, fontSize: 28, lineHeight: 1.1 }}>
        {m.subject}
      </h2>
      {m.cat === "hidden" ? (
        <p className="muted" style={{ margin: 0 }}>
          Masqué : pub ou newsletter. Je ne te dérange pas avec ça.
        </p>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 10 }}>
            <div className="box">
              <span className="k">RÉSUMÉ</span>
              <span style={{ fontWeight: 600 }}>{m.sum}</span>
            </div>
            <div className="box acc">
              <span className="k">CE QUE TU DOIS FAIRE</span>
              <span style={{ fontWeight: 700 }}>{m.todo || "Rien."}</span>
            </div>
          </div>
          <div className="row">
            {(m.task || m.event) && (
              <button
                className="btn ok"
                onClick={() => {
                  const p = proposeFromMail(m);
                  if (p) toast(`Proposé : ${p.title} · ${fullDay(parseLocal(p.start))} ${hm(parseLocal(p.start))}. Valide-le dans « Ta journée » ou l'agenda.`, 4500);
                }}
              >
                Créer la tâche
              </button>
            )}
            <button className="btn" onClick={() => askDraft(m)}>
              Rédiger une réponse
            </button>
            {m.address && (
              <button className="btn" onClick={() => goTrip(router, m.address!, null)}>
                Comment j&apos;y vais ?
              </button>
            )}
            {sch && (
              <button
                className="btn"
                onClick={() => {
                  const ns = m.statusHint ?? "Réponse reçue";
                  const p = propose({ kind: "status", schoolId: sch.id, newStatus: ns, title: `Suivi ${sch.ecole} → ${ns}`, start: localIso(new Date()), end: localIso(new Date()), mailId: m.id });
                  editProposal(p.id);
                }}
              >
                Mettre à jour le suivi
              </button>
            )}
          </div>
        </>
      )}
      {ms.draft != null && ms.draft !== "" && <DraftBox m={m} />}
      {ms.replied && ms.sent && (
        <div className="card">
          <span className="k">TA RÉPONSE (ENVOI SIMULÉ)</span>
          <div className="body">{ms.sent}</div>
        </div>
      )}
      <details>
        <summary className="small" style={{ fontWeight: 800, cursor: "pointer" }}>
          Voir le mail
        </summary>
        <div className="body" style={{ marginTop: 8 }}>
          {m.body}
        </div>
      </details>
    </>
  );
}

type Filter = "prio" | MailCat;
export function MailView() {
  const st = useFriyday();
  const mails = allMails();
  const [acc, setAcc] = useState<"all" | "gmail" | "outlook">("all");
  const [cat, setCat] = useState<Filter>("prio");
  const [sel, setSel] = useState<string | null>(() => intent.mail ?? null);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const detailRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const d = intent.draftFor ? mails.find((m) => m.id === intent.draftFor) : undefined;
    intent.mail = undefined;
    intent.draftFor = undefined;
    if (d) askDraft(d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const inAcc = mails.filter((m) => acc === "all" || m.acc === acc);
  let list = inAcc;
  if (hits) list = hits.map((id) => inAcc.find((m) => m.id === id)).filter((m): m is Mail => Boolean(m));
  else list = sortMails(cat === "prio" ? inAcc.filter((m) => m.cat !== "hidden") : inAcc.filter((m) => m.cat === cat), st.mailState);
  const cur = mails.find((m) => m.id === sel) ?? list[0];
  const cnt = (c: Filter) => inAcc.filter((m) => (c === "prio" ? m.cat !== "hidden" : m.cat === c)).length;

  const fb = (k: Filter, label: string, dot?: string) => (
    <button
      key={k}
      className={`fb${cat === k && !hits ? " on" : ""}`}
      onClick={() => {
        setCat(k);
        setHits(null);
        setQ("");
        setSel(null);
      }}
    >
      <span>
        {dot && <i style={{ background: dot }} />}
        {label}
      </span>
      <span className="sg small">{cnt(k)}</span>
    </button>
  );

  return (
    <div className="mail">
      <div className="tile flt">
        <span className="k" style={{ padding: "0 12px 4px" }}>
          COMPTES
        </span>
        {(["all", "gmail", "outlook"] as const).map((a) => (
          <button key={a} className={`fb${acc === a ? " on" : ""}`} onClick={() => setAcc(a)}>
            {a === "all" ? "Tous" : a === "gmail" ? "Gmail perso" : "Outlook MCI"}
          </button>
        ))}
        <span className="k" style={{ padding: "14px 12px 4px" }}>
          PRIORITÉ
        </span>
        {fb("prio", "Importants")}
        {fb("mci", "MCI Sport", "var(--m)")}
        {fb("ecole", "Écoles", "var(--e)")}
        {fb("rdv", "Rdv & dates", "var(--g)")}
        {fb("admin", "Admin perso", "var(--i)")}
        <div style={{ height: 10 }} />
        {fb("hidden", "Masqués (pub, newsletters)")}
      </div>

      <div className="tile" style={{ padding: 12 }}>
        <form
          className="row"
          style={{ flexWrap: "nowrap" }}
          onSubmit={async (e) => {
            e.preventDefault();
            const v = q.trim();
            if (!v) return setHits(null);
            setBusy(true);
            const ids = await searchMails(v);
            setBusy(false);
            setHits(ids);
            setSel(ids[0] ?? null);
          }}
        >
          <label className="sr" htmlFor="mq">
            Rechercher
          </label>
          <input className="f" id="mq" placeholder="« le mail de l'école sur les documents »" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn sm" type="submit" disabled={busy}>
            {busy ? "…" : "OK"}
          </button>
        </form>
        {hits && (
          <div className="row small" style={{ fontWeight: 700 }}>
            {hits.length} résultat(s){" "}
            <button
              className="btn sm ghost"
              onClick={() => {
                setHits(null);
                setQ("");
              }}
            >
              Effacer
            </button>
          </div>
        )}
        <div className="ml">
          {list.length ? (
            list.map((x) => (
              <button
                key={x.id}
                className={`mi${cur && x.id === cur.id ? " on" : ""}${mailDone(x, st.mailState) ? " done" : ""}`}
                onClick={() => {
                  setSel(x.id);
                  if (window.innerWidth < 1100) setTimeout(() => detailRef.current?.scrollIntoView({ behavior: "smooth" }), 30);
                }}
              >
                <span className="top">
                  <span className={`pill p-${x.cat}`}>{CAT[x.cat]}</span>
                  {x.from}
                  <span className="sg muted" style={{ marginLeft: "auto", fontSize: 12 }}>
                    {sameDay(x.date, new Date()) ? hm(x.date) : `${DAYS[x.date.getDay()]} ${x.date.getDate()}`}
                  </span>
                </span>
                <b style={{ fontSize: 14 }}>{x.subject}</b>
                <span className="sum">{x.sum}</span>
              </button>
            ))
          ) : (
            <p className="empty">Rien ici.</p>
          )}
        </div>
      </div>

      <div className="tile md" ref={detailRef}>
        {cur ? <Detail m={cur} /> : <p className="empty">Choisis un mail.</p>}
      </div>
    </div>
  );
}
