"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CALS } from "@/lib/friyday/data";
import { freeSlots } from "@/lib/friyday/actions";
import { proposalWarn } from "@/lib/friyday/logic";
import { acceptProposal, closeModal, getState, intent, openModal, propose, refuseProposal, toast, updateProposal, useFriyday, useUI } from "@/lib/friyday/store";
import { addD, durTxt, fullDay, hm, parseLocal, ymd } from "@/lib/friyday/time";
import { APP_STATUSES, type AppStatus, type CalEvent, type CalId, type Proposal } from "@/lib/friyday/types";
import { isPhysicalPlace } from "@/lib/friyday/logic";

/* ---------- fenêtre modale + toast ---------- */
export function ModalRoot() {
  const { modal } = useUI();
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!modal) return;
    const f = boxRef.current?.querySelector<HTMLElement>("input,select,textarea,button");
    f?.focus();
    const k = (e: KeyboardEvent) => e.key === "Escape" && closeModal();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [modal]);
  if (!modal) return null;
  return (
    <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && closeModal()}>
      <div className="mbox" ref={boxRef} style={modal.wide ? { width: "min(1000px,100%)" } : undefined}>
        {modal.render()}
      </div>
    </div>
  );
}
export function ToastRoot() {
  const { toast: t } = useUI();
  if (!t) return null;
  return (
    <div className="toast" role="status" key={t.key}>
      {t.msg}
    </div>
  );
}

/* ---------- carte « proposition » : Valider / Modifier / Refuser ---------- */
export function PropCard({ p, compact }: { p: Proposal; compact?: boolean }) {
  const a = parseLocal(p.start);
  const b = parseLocal(p.end);
  const when = p.kind === "status" ? `Suivi candidature → ${p.newStatus}` : `${fullDay(a)} · ${hm(a)}–${hm(b)} · ${CALS[p.cal]}`;
  return (
    <div className={compact ? "prop" : "card"}>
      {!compact && <span className="k">PROPOSITION · À VALIDER</span>}
      <b>{p.title}</b>
      <span className="small muted" style={{ fontWeight: 700 }}>
        {when}
        {p.why ? ` · ${p.why}` : ""}
      </span>
      {p.status === "pending" ? (
        <div className="row">
          <button className="btn ok sm" onClick={() => acceptProposal(p.id)}>
            Valider
          </button>
          <button className="btn sm" onClick={() => editProposal(p.id)}>
            Modifier
          </button>
          <button className="btn sm ghost" onClick={() => refuseProposal(p.id)}>
            Refuser
          </button>
        </div>
      ) : p.status === "accepted" ? (
        <span className="pill p-ecole" style={{ alignSelf: "flex-start" }}>
          Validé
        </span>
      ) : (
        <span className="pill p-hidden" style={{ alignSelf: "flex-start" }}>
          Refusé
        </span>
      )}
    </div>
  );
}
export function PropById({ id, compact }: { id: string; compact?: boolean }) {
  const st = useFriyday();
  const p = st.proposals.find((x) => x.id === id);
  return p ? <PropCard p={p} compact={compact} /> : null;
}

function EditStatus({ p }: { p: Proposal }) {
  const [v, setV] = useState<AppStatus>(p.newStatus ?? "À envoyer");
  return (
    <>
      <h2 className="sg" style={{ margin: 0 }}>
        Modifier le statut
      </h2>
      <label className="l" htmlFor="mSt">
        Nouveau statut
      </label>
      <select className="f" id="mSt" value={v} onChange={(e) => setV(e.target.value as AppStatus)}>
        {APP_STATUSES.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
      <div className="row">
        <button
          className="btn ok"
          onClick={() => {
            updateProposal(p.id, { newStatus: v, title: p.title.replace(/→ .*$/, `→ ${v}`) });
            closeModal();
            acceptProposal(p.id);
          }}
        >
          Valider
        </button>
        <button className="btn" onClick={closeModal}>
          Annuler
        </button>
      </div>
    </>
  );
}

function EditEvent({ p }: { p: Proposal }) {
  const a = parseLocal(p.start);
  const b = parseLocal(p.end);
  const [title, setTitle] = useState(p.title);
  const [day, setDay] = useState(ymd(a));
  const [s, setS] = useState(hm(a));
  const [e, setE] = useState(hm(b));
  const [cal, setCal] = useState<CalId>(p.cal);
  const warn = proposalWarn({ start: `${day}T${s}`, end: `${day}T${e}` }, getState().settings);
  const other = () => {
    const dur = Math.max(15, (b.getTime() - a.getTime()) / 60000);
    const after = parseLocal(`${day}T${e}`);
    const sl = freeSlots(dur, after, addD(after, 14), 1)[0];
    if (sl) {
      setDay(ymd(sl.start));
      setS(hm(sl.start));
      setE(hm(sl.end));
    } else toast("Rien de libre dans les 2 semaines suivantes.");
  };
  return (
    <>
      <h2 className="sg" style={{ margin: 0 }}>
        Modifier avant de valider
      </h2>
      <label className="l" htmlFor="mT">
        Quoi
      </label>
      <input className="f" id="mT" value={title} onChange={(ev) => setTitle(ev.target.value)} />
      <div className="row">
        <div style={{ flex: 1 }}>
          <label className="l" htmlFor="mD">
            Jour
          </label>
          <input className="f" type="date" id="mD" value={day} onChange={(ev) => setDay(ev.target.value)} />
        </div>
        <div style={{ flex: 1 }}>
          <label className="l" htmlFor="mS">
            Début
          </label>
          <input className="f" type="time" id="mS" value={s} onChange={(ev) => setS(ev.target.value)} />
        </div>
        <div style={{ flex: 1 }}>
          <label className="l" htmlFor="mE">
            Fin
          </label>
          <input className="f" type="time" id="mE" value={e} onChange={(ev) => setE(ev.target.value)} />
        </div>
      </div>
      <label className="l" htmlFor="mC">
        Calendrier
      </label>
      <select className="f" id="mC" value={cal} onChange={(ev) => setCal(ev.target.value as CalId)}>
        {(Object.keys(CALS) as CalId[]).map((k) => (
          <option key={k} value={k}>
            {CALS[k]}
          </option>
        ))}
      </select>
      <p className="small" style={{ margin: "4px 0 0", fontWeight: 700, color: "var(--accink)" }} aria-live="polite">
        {warn}
      </p>
      <div className="row">
        <button
          className="btn ok"
          disabled={Boolean(warn)}
          onClick={() => {
            updateProposal(p.id, { title: title.trim() || p.title, start: `${day}T${s}`, end: `${day}T${e}`, cal });
            closeModal();
            acceptProposal(p.id);
          }}
        >
          Valider avec ces changements
        </button>
        <button className="btn" onClick={other}>
          Autre créneau libre
        </button>
        <button className="btn" onClick={closeModal}>
          Annuler
        </button>
      </div>
    </>
  );
}
export function editProposal(id: string) {
  const p = getState().proposals.find((x) => x.id === id);
  if (!p) return;
  openModal(() => (p.kind === "status" ? <EditStatus p={p} /> : <EditEvent p={p} />));
}

/* ---------- trouver un créneau ---------- */
function FindSlot({ preTitle, preDur }: { preTitle?: string; preDur?: number }) {
  const [title, setTitle] = useState(preTitle ?? "");
  const [dur, setDur] = useState(preDur ?? 120);
  const [win, setWin] = useState(7);
  const [cal, setCal] = useState<CalId>("google");
  const st = getState();
  const slots = freeSlots(dur, new Date(), addD(new Date(), win), 4, { perDay: 1 });
  return (
    <>
      <h2 className="sg" style={{ margin: 0 }}>
        Trouver un créneau
      </h2>
      <label className="l" htmlFor="fT">
        Pour quoi ?
      </label>
      <input className="f" id="fT" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="ex. Préparer le dossier UNIL" />
      <div className="row">
        <div style={{ flex: 1 }}>
          <label className="l" htmlFor="fD">
            Durée
          </label>
          <select className="f" id="fD" value={dur} onChange={(e) => setDur(Number(e.target.value))}>
            {[30, 60, 90, 120, 180].map((m) => (
              <option key={m} value={m}>
                {durTxt(m)}
              </option>
            ))}
          </select>
        </div>
        <div style={{ flex: 1 }}>
          <label className="l" htmlFor="fW">
            Quand
          </label>
          <select className="f" id="fW" value={win} onChange={(e) => setWin(Number(e.target.value))}>
            <option value={7}>Cette semaine</option>
            <option value={14}>2 semaines</option>
            <option value={30}>Ce mois</option>
          </select>
        </div>
        <div style={{ flex: 1 }}>
          <label className="l" htmlFor="fC">
            Calendrier
          </label>
          <select className="f" id="fC" value={cal} onChange={(e) => setCal(e.target.value as CalId)}>
            {(Object.keys(CALS) as CalId[]).map((k) => (
              <option key={k} value={k}>
                {CALS[k]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {slots.length ? (
          <>
            <span className="k">
              LIBRE (HORS CHABBAT, {st.settings.dayStart}H–{st.settings.dayEnd}H)
            </span>
            {slots.map((s) => (
              <button
                key={s.start.toISOString()}
                className="btn"
                style={{ justifyContent: "space-between" }}
                onClick={() => {
                  closeModal();
                  propose({ title: title.trim() || "Bloc de travail", start: s.start, end: s.end, cal, why: "créneau libre" });
                  toast("Proposé. Valide-le pour l'ajouter.");
                }}
              >
                {fullDay(s.start)}
                <b>
                  {hm(s.start)}–{hm(s.end)}
                </b>
              </button>
            ))}
          </>
        ) : (
          <p className="empty">Rien de libre sur cette période.</p>
        )}
      </div>
      <div className="row">
        <button className="btn" onClick={closeModal}>
          Fermer
        </button>
      </div>
    </>
  );
}
export const findSlotModal = (preTitle?: string, preDur?: number) => openModal(() => <FindSlot preTitle={preTitle} preDur={preDur} />);

/* ---------- détail d'un événement ---------- */
function EventBox({ x }: { x: CalEvent }) {
  const router = useRouter();
  return (
    <>
      <span className={`pill p-${x.cal === "mci" ? "mci" : x.cal === "google" ? "rdv" : "admin"}`} style={{ alignSelf: "flex-start" }}>
        {CALS[x.cal]}
      </span>
      <h2 className="sg" style={{ margin: 0 }}>
        {x.title}
      </h2>
      <p style={{ margin: 0, fontWeight: 700 }}>
        {fullDay(x.start)} · {hm(x.start)}–{hm(x.end)}
      </p>
      {x.loc && (
        <p className="muted" style={{ margin: 0 }}>
          {x.loc}
        </p>
      )}
      {x.note && <p style={{ margin: 0 }}>{x.note}</p>}
      {x.sample && <p className="small muted" style={{ margin: 0 }}>Événement d&apos;exemple (tes vrais agendas arrivent en phase 5).</p>}
      <div className="row">
        {isPhysicalPlace(x.loc) && (
          <button
            className="btn ok"
            onClick={() => {
              closeModal();
              goTrip(router, x.loc!, x.start);
            }}
          >
            Comment j&apos;y vais ?
          </button>
        )}
        <button className="btn" onClick={closeModal}>
          Fermer
        </button>
      </div>
    </>
  );
}
export const eventModal = (x: CalEvent) => openModal(() => <EventBox x={x} />);

export function goTrip(router: ReturnType<typeof useRouter>, to: string, at?: Date | null) {
  intent.trip = { to, at: at ? at.toISOString() : undefined };
  router.push("/carte");
}

export function Thinking({ children }: { children: ReactNode }) {
  return <p className="thinking">{children}</p>;
}
