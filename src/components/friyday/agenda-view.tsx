"use client";
import { useEffect, useRef, useState } from "react";
import { blocksBetween, CALS } from "@/lib/friyday/data";
import { eventsBetween, useFriyday } from "@/lib/friyday/store";
import { addD, cap, DAYS, fullDay, hm, MONTHS, pad, parseLocal, sameDay, sod, ymd } from "@/lib/friyday/time";
import type { CalEvent, CalId } from "@/lib/friyday/types";
import { editProposal, eventModal, findSlotModal, PropCard } from "./ui";

const HSTART = 7;
const HEND = 23;
const PXH = 52;
type Mode = "day" | "week" | "month";

function range(mode: Mode, ref: Date): [Date, Date, number] {
  const r = sod(ref);
  if (mode === "day") return [r, addD(r, 1), 1];
  if (mode === "week") {
    const m = addD(r, -((r.getDay() + 6) % 7));
    return [m, addD(m, 7), 7];
  }
  const f = new Date(r.getFullYear(), r.getMonth(), 1);
  const s = addD(f, -((f.getDay() + 6) % 7));
  return [s, addD(s, 42), 42];
}
function title(mode: Mode, ref: Date) {
  const [a, b] = range(mode, ref);
  if (mode === "day") return cap(fullDay(a));
  if (mode === "month") return `${cap(MONTHS[ref.getMonth()])} ${ref.getFullYear()}`;
  const e = addD(b, -1);
  return `${a.getDate()}${a.getMonth() !== e.getMonth() ? ` ${MONTHS[a.getMonth()]}` : ""} – ${e.getDate()} ${MONTHS[e.getMonth()]} ${e.getFullYear()}`;
}

export function AgendaView() {
  const st = useFriyday();
  const [mode, setMode] = useState<Mode>(() => (typeof window !== "undefined" && window.innerWidth < 700 ? "day" : "week"));
  const [ref, setRef] = useState(() => sod(new Date()));
  const [srcOn, setSrcOn] = useState<Record<CalId, boolean>>({ google: true, mci: true, icloud: true });
  const calb = useRef<HTMLDivElement>(null);
  const [a, , n] = range(mode, ref);
  const now = new Date();
  const pend = st.proposals.filter((p) => p.status === "pending" && p.kind !== "status");
  const evIn = (x: Date, y: Date) => eventsBetween(x, y, st).filter((e) => srcOn[e.cal]);

  useEffect(() => {
    if (calb.current) calb.current.scrollTop = Math.max(0, (Math.min(Math.max(new Date().getHours(), 8), 18) - HSTART - 1) * PXH);
  }, [mode]);

  const nav = (k: number) => {
    if (!k) return setRef(sod(new Date()));
    if (mode === "month") setRef(new Date(ref.getFullYear(), ref.getMonth() + k, 1));
    else setRef(addD(ref, k * (mode === "day" ? 1 : 7)));
  };
  const y = (d: Date) => (d.getHours() + d.getMinutes() / 60 - HSTART) * PXH;

  return (
    <>
      <div className="toolbar">
        <div className="seg" role="group" aria-label="Vue">
          {(
            [
              ["day", "Jour"],
              ["week", "Semaine"],
              ["month", "Mois"],
            ] as [Mode, string][]
          ).map(([k, l]) => (
            <button key={k} className={mode === k ? "on" : ""} aria-pressed={mode === k} onClick={() => setMode(k)}>
              {l}
            </button>
          ))}
        </div>
        <button className="btn sm" onClick={() => nav(-1)} aria-label="Précédent">
          ‹
        </button>
        <button className="btn sm" onClick={() => nav(0)}>
          Aujourd&apos;hui
        </button>
        <button className="btn sm" onClick={() => nav(1)} aria-label="Suivant">
          ›
        </button>
        <b className="sg" style={{ fontSize: 20, margin: "0 6px" }}>
          {title(mode, ref)}
        </b>
        <span style={{ flex: 1 }} />
        {(Object.keys(CALS) as CalId[]).map((k) => (
          <button key={k} className={`chip c-${k}${srcOn[k] ? "" : " off"}`} aria-pressed={srcOn[k]} onClick={() => setSrcOn({ ...srcOn, [k]: !srcOn[k] })}>
            <i />
            {CALS[k]}
          </button>
        ))}
        <button className="btn ok sm" onClick={() => findSlotModal()}>
          Trouver un créneau
        </button>
      </div>

      {pend.length > 0 && (
        <div className="tile" style={{ marginBottom: 12, gap: 8 }}>
          <div className="t">
            <span>À VALIDER · {pend.length}</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(280px,1fr))", gap: 8 }}>
            {pend.map((p) => (
              <PropCard key={p.id} p={p} compact />
            ))}
          </div>
        </div>
      )}

      {mode === "month" ? (
        <div className="cal">
          <div className="calh" style={{ gridTemplateColumns: "repeat(7,minmax(0,1fr))" }}>
            {DAYS.slice(1)
              .concat(DAYS[0])
              .map((d) => (
                <div key={d}>{d}</div>
              ))}
          </div>
          <div className="month">
            {Array.from({ length: 42 }, (_, i) => {
              const d = addD(a, i);
              const de = addD(d, 1);
              const evs = evIn(d, de);
              const noon = new Date(d.getTime() + 12 * 3600e3);
              const sh = blocksBetween(d, de).find((x) => x.start <= noon && x.end >= noon);
              const pp = pend.filter((p) => sameDay(parseLocal(p.start), d));
              return (
                <button
                  key={ymd(d)}
                  className={`mc${d.getMonth() !== ref.getMonth() ? " out" : ""}${sameDay(d, now) ? " today" : ""}${sh ? " sh" : ""}`}
                  onClick={() => {
                    setRef(d);
                    setMode("day");
                  }}
                >
                  <span className="n">{d.getDate()}</span>
                  {sh && (
                    <span className="small muted" style={{ fontWeight: 800, fontSize: 10.5 }}>
                      {sh.label}
                    </span>
                  )}
                  {evs.slice(0, 3).map((e) => (
                    <span key={e.id} className={`mev c-${e.cal}`}>
                      {hm(e.start)} {e.title}
                    </span>
                  ))}
                  {evs.length > 3 && <span className="small muted">+{evs.length - 3}</span>}
                  {pp.map((p) => (
                    <span key={p.id} className="mev" style={{ background: "var(--accsoft)", color: "var(--accsofti)" }}>
                      ? {p.title}
                    </span>
                  ))}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="cal">
          <div className="calh" style={{ gridTemplateColumns: `52px repeat(${n},minmax(0,1fr))` }}>
            <div />
            {Array.from({ length: n }, (_, i) => {
              const d = addD(a, i);
              return (
                <div key={i} className={sameDay(d, now) ? "today" : ""}>
                  {DAYS[d.getDay()]} {d.getDate()}
                </div>
              );
            })}
          </div>
          <div className="calb" ref={calb} style={{ gridTemplateColumns: `52px repeat(${n},minmax(0,1fr))`, height: (HEND - HSTART) * PXH }}>
            <div className="hcol">
              {Array.from({ length: HEND - HSTART - 1 }, (_, i) => (
                <div key={i} style={{ top: (i + 1) * PXH }}>
                  {pad(HSTART + i + 1)}h
                </div>
              ))}
            </div>
            {Array.from({ length: n }, (_, i) => {
              const d = addD(a, i);
              const d0 = new Date(d);
              d0.setHours(HSTART, 0, 0, 0);
              const d1 = new Date(d);
              d1.setHours(HEND, 0, 0, 0);
              const evs = evIn(d0, d1);
              const lanes: Date[] = [];
              const laneOf = new Map<CalEvent, number>();
              for (const e of evs) {
                let l = lanes.findIndex((end) => end <= e.start);
                if (l < 0) {
                  l = lanes.length;
                  lanes.push(e.end);
                } else lanes[l] = e.end;
                laneOf.set(e, l);
              }
              const L = Math.max(1, lanes.length);
              return (
                <div key={i} className={`dcol${sameDay(d, now) ? " today" : ""}`}>
                  {Array.from({ length: HEND - HSTART - 1 }, (_, h) => (
                    <div key={h} className="hl" style={{ top: (h + 1) * PXH }} />
                  ))}
                  {blocksBetween(d0, d1).map((bl) => {
                    const s = bl.start < d0 ? d0 : bl.start;
                    const e = bl.end > d1 ? d1 : bl.end;
                    return (
                      <div key={bl.start.toISOString()} className="blk" style={{ top: y(s), height: y(e) - y(s) }}>
                        {bl.label.toUpperCase()}
                        {bl.start >= d0 ? ` · DÈS ${hm(bl.start)}` : ""}
                        {bl.end <= d1 ? ` · FIN ${hm(bl.end)}` : ""}
                      </div>
                    );
                  })}
                  {evs.map((e) => {
                    const s = e.start < d0 ? d0 : e.start;
                    const en = e.end > d1 ? d1 : e.end;
                    const l = laneOf.get(e) ?? 0;
                    return (
                      <button
                        key={e.id}
                        className={`ev c-${e.cal}`}
                        onClick={() => eventModal(e)}
                        style={{ top: y(s), height: Math.max(22, y(en) - y(s) - 2), left: `calc(${(l * 100) / L}% + 3px)`, right: "auto", width: `calc(${100 / L}% - 6px)` }}
                      >
                        <b>{e.title}</b>
                        <span>
                          {hm(e.start)}–{hm(e.end)}
                          {n === 1 && e.loc ? ` · ${e.loc}` : ""}
                        </span>
                      </button>
                    );
                  })}
                  {pend
                    .filter((p) => sameDay(parseLocal(p.start), d))
                    .map((p) => {
                      const s = parseLocal(p.start);
                      const en = parseLocal(p.end);
                      return (
                        <button key={p.id} className="ev prop" onClick={() => editProposal(p.id)} style={{ top: y(s), height: Math.max(22, y(en) - y(s) - 2) }}>
                          <b>? {p.title}</b>
                          <span>
                            {hm(s)}–{hm(en)} · à valider
                          </span>
                        </button>
                      );
                    })}
                  {sameDay(d, now) && now.getHours() >= HSTART && now.getHours() < HEND && <div className="now" style={{ top: y(now) }} />}
                </div>
              );
            })}
          </div>
        </div>
      )}
      <p className="small muted" style={{ marginTop: 10 }}>
        Zones hachurées : Chabbat et fêtes (Hebcal, Genève, havdala à la tombée de la nuit). Rien n&apos;y est proposé. Les créneaux proposés restent entre {st.settings.dayStart}h et {st.settings.dayEnd}h.
      </p>
    </>
  );
}
