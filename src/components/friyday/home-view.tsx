"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CAT, CALS, nextBlock } from "@/lib/friyday/data";
import { friydaySays, isPhysicalPlace, mailDone, prioMails, schoolDeadlines } from "@/lib/friyday/logic";
import { allEvents, allMails, eventsBetween, intent, useFriyday } from "@/lib/friyday/store";
import { addD, dayLabel, DAYS, fullDay, hm, pad, sameDay, sod } from "@/lib/friyday/time";
import { eventModal, goTrip, PropCard } from "./ui";

export function HomeView() {
  const st = useFriyday();
  const router = useRouter();
  const [, tick] = useState(0);
  useEffect(() => {
    const i = setInterval(() => tick((x) => x + 1), 60_000);
    return () => clearInterval(i);
  }, []);

  const now = new Date();
  const evs = allEvents(st);
  const cur = evs.find((e) => e.start <= now && e.end > now);
  const nx = evs.find((e) => e.start > now);
  let count = "—";
  let nxt = "Rien de prévu.";
  if (nx) {
    const mins = Math.round((nx.start.getTime() - now.getTime()) / 60000);
    nxt = `Prochain · ${nx.title} ${sameDay(nx.start, now) ? "à " : `${dayLabel(nx.start)} `}${hm(nx.start)}`;
    count = mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)}h${pad(mins % 60)}`;
  }
  if (cur) nxt = `En ce moment · ${cur.title} jusqu'à ${hm(cur.end)}. ${nxt}`;
  const today = eventsBetween(sod(now), addD(sod(now), 1), st);
  const bl = nextBlock(now);
  const pend = st.proposals.filter((p) => p.status === "pending");
  const mails = prioMails(allMails(), st.mailState).filter((m) => !mailDone(m, st.mailState)).slice(0, 4);
  const dls = schoolDeadlines().slice(0, 3);
  const says = friydaySays({ today, mails: allMails(), mailState: st.mailState, pending: pend.length });
  const tripTarget = nx && isPhysicalPlace(nx.loc) ? nx : null;

  return (
    <div className="bento">
      <div className="tile hero">
        <div className="t">
          <span>TA JOURNÉE · {fullDay(now).toUpperCase()}</span>
        </div>
        <div>
          <div style={{ font: "700 15px var(--font-mr),Manrope,sans-serif", color: "#B3ADA6" }}>{nxt}</div>
          <div className="count">{count}</div>
        </div>
        <p className="say">{says}</p>
        <div className="row">
          {mails[0]?.replyTo && (
            <button
              className="btn ok"
              onClick={() => {
                intent.mail = mails[0].id;
                intent.draftFor = mails[0].id;
                router.push("/mail");
              }}
            >
              Répondre à {mails[0].replyTo}
            </button>
          )}
          {tripTarget && (
            <button className="btn" style={{ background: "#262321", color: "#fff" }} onClick={() => goTrip(router, tripTarget.loc!, tripTarget.start)}>
              Comment j&apos;y vais ?
            </button>
          )}
        </div>
      </div>

      <div className="tile" style={{ gridRow: "span 2" }}>
        <div className="t">
          <span>AGENDA · AUJOURD&apos;HUI</span>
          <Link className="btn sm" href="/agenda">
            Semaine
          </Link>
        </div>
        {today.length ? (
          today.map((e) => (
            <button key={e.id} className={`ag-item c-${e.cal}`} style={{ border: 0, textAlign: "left", width: "100%" }} onClick={() => eventModal(e)}>
              <span className="h">{hm(e.start)}</span>
              <span>
                <b>{e.title}</b>
                <span>
                  {CALS[e.cal]}
                  {e.loc ? ` · ${e.loc}` : ""}
                </span>
              </span>
            </button>
          ))
        ) : (
          <p className="empty">Journée libre.</p>
        )}
      </div>

      <div className="tile shabt">
        <div className="t">
          <span>{bl ? bl.label.toUpperCase() : "CHABBAT"}</span>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#FFD27A" strokeWidth="1.8" aria-hidden="true">
            <path d="M8 22V11h3v11M13 22V11h3v11" />
            <path d="M9.5 8c-1-1-1-2.5 0-4 1 1.5 1 3 0 4zM14.5 8c-1-1-1-2.5 0-4 1 1.5 1 3 0 4z" />
          </svg>
        </div>
        {bl ? (
          bl.start <= now ? (
            <>
              <div className="big">en cours</div>
              <div className="small" style={{ color: "#DAD6F7", fontWeight: 700 }}>
                Fin {dayLabel(bl.end)} {hm(bl.end)}
              </div>
            </>
          ) : (
            <>
              <div className="big">
                {DAYS[bl.start.getDay()]} {hm(bl.start)}
              </div>
              <div className="small" style={{ color: "#DAD6F7", fontWeight: 700 }}>
                → {DAYS[bl.end.getDay()]} {hm(bl.end)} · {fullDay(bl.start)}. Agenda bloqué.
              </div>
            </>
          )
        ) : (
          <p>Pas de données.</p>
        )}
        <div className="small" style={{ color: "#C7C2F0" }}>
          Horaires Hebcal · Genève
        </div>
      </div>

      <div className="tile">
        <div className="t">
          <span>ÉCOLES · DATES LIMITES</span>
          <Link className="btn sm" href="/ecoles">
            Voir
          </Link>
        </div>
        {dls.length ? (
          dls.map((x, i) => (
            <div key={x.label} style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
              <span className="sg" style={{ whiteSpace: "nowrap", flexShrink: 0, minWidth: 64, fontSize: i === 0 ? 34 : 18, fontWeight: 700, color: "var(--accink)" }}>
                J-{x.days}
              </span>
              <span className="small" style={{ fontWeight: 700 }}>
                {x.label}
              </span>
            </div>
          ))
        ) : (
          <p className="empty">Aucune date limite 2027 publiée pour l&apos;instant. Je surveille.</p>
        )}
      </div>

      <div className="tile span2">
        <div className="t">
          <span>MAILS PRIORITAIRES</span>
          <Link className="btn sm" href="/mail">
            Boîte
          </Link>
        </div>
        {mails.length ? (
          mails.map((m) => (
            <button
              key={m.id}
              className="mrow"
              onClick={() => {
                intent.mail = m.id;
                router.push("/mail");
              }}
            >
              <span className={`pill p-${m.cat}`}>{CAT[m.cat]}</span>
              <span className="s">{m.subject}</span>
              <span className="small muted" style={{ fontWeight: 700 }}>
                {m.from}
              </span>
            </button>
          ))
        ) : (
          <p className="empty">Rien d&apos;urgent. Propre.</p>
        )}
      </div>

      <div className="tile span2 valt">
        <div className="t">
          <span>À VALIDER</span>
          <span>{pend.length}</span>
        </div>
        {pend.length ? (
          pend.slice(0, 3).map((p) => <PropCard key={p.id} p={p} compact />)
        ) : (
          <p className="empty" style={{ color: "var(--accsofti)" }}>
            Rien en attente. Ouvre un mail et fais « Créer la tâche », ou demande-moi « trouve-moi 2h cette semaine ».
          </p>
        )}
        {pend.length > 3 && (
          <Link className="btn sm" href="/agenda" style={{ alignSelf: "flex-start" }}>
            Voir les {pend.length}
          </Link>
        )}
      </div>
    </div>
  );
}
