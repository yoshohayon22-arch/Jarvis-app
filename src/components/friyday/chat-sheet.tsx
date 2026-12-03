"use client";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { CAT, NF, shortSchool } from "@/lib/friyday/data";
import { fmtPrice, safeUrl, scoreCol } from "@/lib/friyday/logic";
import { allMails, intent, setChat, setChatOpen, useFriyday, useUI } from "@/lib/friyday/store";
import { SCHOOLS } from "@/lib/friyday/data";
import { fullDay, hm, parseLocal } from "@/lib/friyday/time";
import type { ChatCard } from "@/lib/friyday/types";
import { PropById } from "./ui";
import { DraftBox } from "./mail-view";
import { TripCard } from "./trip-card";
import { schoolSheet } from "./ecoles-view";

/** Gras **…** et retours à la ligne, sans HTML brut. */
function Txt({ s }: { s: string }) {
  return (
    <div className="txt">
      {s.split("\n").map((line, i) => (
        <span key={i}>
          {i > 0 && <br />}
          {line.split(/\*\*(.+?)\*\*/g).map((part, j) => (j % 2 ? <b key={j}>{part}</b> : part))}
        </span>
      ))}
    </div>
  );
}

function Card({ c }: { c: ChatCard }) {
  const router = useRouter();
  const st = useFriyday();
  switch (c.type) {
    case "prop":
      return <PropById id={c.id} />;
    case "mail": {
      const m = allMails().find((x) => x.id === c.id);
      if (!m) return null;
      return (
        <button
          className="card"
          style={{ textAlign: "left" }}
          onClick={() => {
            intent.mail = m.id;
            router.push("/mail");
          }}
        >
          <span className="row">
            <span className={`pill p-${m.cat}`}>{CAT[m.cat]}</span>
            <b className="small">{m.from}</b>
          </span>
          <b>{m.subject}</b>
          <span className="small muted" style={{ fontWeight: 600 }}>
            {m.todo || m.sum}
          </span>
        </button>
      );
    }
    case "draft": {
      const m = allMails().find((x) => x.id === c.id);
      if (!m) return null;
      const ms = st.mailState[m.id];
      if (ms?.draft) return <DraftBox m={m} />;
      if (ms?.replied)
        return (
          <div className="card">
            <span className="k">RÉPONSE À {m.from.toUpperCase()}</span>
            <span className="pill p-ecole" style={{ alignSelf: "flex-start" }}>
              Envoyé (simulé)
            </span>
          </div>
        );
      return null;
    }
    case "school": {
      const s = SCHOOLS.find((x) => x.id === c.id);
      if (!s) return null;
      return (
        <button className="card" style={{ textAlign: "left" }} onClick={() => schoolSheet(s)}>
          <span className="row" style={{ justifyContent: "space-between" }}>
            <span className="pill p-ecole">{s.pays}</span>
            <b className="sg" style={{ fontSize: 22, color: scoreCol(s.note) }}>
              {s.note}/10
            </b>
          </span>
          <b>{s.programme}</b>
          <span className="small muted" style={{ fontWeight: 600 }}>
            {shortSchool(s)} · {fmtPrice(s)} · {s.date_limite_iso ?? NF}
          </span>
        </button>
      );
    }
    case "slots":
      return (
        <div className="card">
          <span className="k">CRÉNEAUX LIBRES</span>
          {c.slots.map((s) => (
            <span key={s[0]} style={{ fontWeight: 700 }}>
              {fullDay(parseLocal(s[0]))} · {hm(parseLocal(s[0]))}–{hm(parseLocal(s[1]))}
            </span>
          ))}
        </div>
      );
    case "trip":
      return <TripCard r={c.trip} to={c.to} rdv={parseLocal(c.at)} />;
    case "links":
      return (
        <div className="card">
          <span className="k">SOURCES WEB</span>
          {c.items.map((i) =>
            safeUrl(i.url) ? (
              <a key={i.url} href={i.url} target="_blank" rel="noopener noreferrer" className="small" style={{ fontWeight: 700 }}>
                {i.title || i.url}
              </a>
            ) : null,
          )}
        </div>
      );
  }
}

export function ChatSheet() {
  const { chatOpen, chatBusy } = useUI();
  const st = useFriyday();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [st.chat, chatOpen, chatBusy]);
  useEffect(() => {
    if (!chatOpen) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector(".modal") && setChatOpen(false);
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [chatOpen]);
  const last = st.chat[st.chat.length - 1];
  return (
    <aside className={`sheet${chatOpen ? " open" : ""}`} aria-label="Chat avec Friyday" aria-hidden={!chatOpen} inert={!chatOpen}>
      <div className="sh-h">
        <b className="sg" style={{ fontSize: 20 }}>
          Friyday
        </b>
        <div className="row">
          <button className="btn sm" onClick={() => setChat([])} disabled={chatBusy}>
            Effacer
          </button>
          <button className="btn sm" onClick={() => setChatOpen(false)} aria-label="Fermer le chat">
            Fermer
          </button>
        </div>
      </div>
      <div className="msgs" ref={box} aria-live="polite">
        {!st.chat.length && (
          <div className="ma">
            <div className="txt">
              <b>Salut Yosh.</b> Demande-moi ce que tu veux : « trouve-moi 2h cette semaine pour le dossier UNIL », « résume mes mails MCI », « comment j&apos;y vais à Cornavin pour 15h », « quelle école est la moins chère ? ». Je propose, tu valides.
            </div>
          </div>
        )}
        {st.chat.map((m, i) =>
          m.role === "user" ? (
            <div className="mu" key={i}>
              {m.text}
            </div>
          ) : (
            <div className="ma" key={i}>
              {m.text && <Txt s={m.text} />}
              {(m.cards ?? []).map((c, j) => (
                <Card key={j} c={c} />
              ))}
              {chatBusy && m === last && <p className="thinking">Friyday réfléchit…</p>}
            </div>
          ),
        )}
      </div>
    </aside>
  );
}
