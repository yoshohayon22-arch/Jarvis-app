"use client";
import { useEffect, useState } from "react";
import { departures, planTrip } from "@/lib/friyday/actions";
import { home, intent, useFriyday } from "@/lib/friyday/store";
import { hm, parseLocal, ymd } from "@/lib/friyday/time";
import { lineColor, stripGe } from "@/lib/friyday/trip";
import type { Departure, TripResult } from "@/lib/friyday/types";
import { GenevaMap } from "./map";
import { TripCard } from "./trip-card";

type Out = { kind: "trip"; r: TripResult; to: string; rdv: Date } | { kind: "deps"; station: string; rows: Departure[]; at: number } | { kind: "msg"; title: string; text?: string } | { kind: "busy"; text: string } | null;

function defaultWhen() {
  const d = new Date(Date.now() + 3600e3);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
  return d;
}

export function CarteView() {
  const st = useFriyday();
  const h = home(st);
  const homeSet = st.settings.home.lat != null;
  // Arrivée depuis « Comment j'y vais ? » (accueil, agenda, mail, chat) : formulaire pré-rempli.
  const [init] = useState(() => {
    const t = intent.trip;
    intent.trip = undefined;
    return t ? { to: t.to, rdv: t.at ? new Date(t.at) : new Date(Date.now() + 30 * 60000) } : null;
  });
  const [from, setFrom] = useState("");
  const [to, setTo] = useState(init?.to ?? "");
  const [date, setDate] = useState(() => ymd(init?.rdv ?? defaultWhen()));
  const [time, setTime] = useState(() => hm(init?.rdv ?? defaultWhen()));
  const [out, setOut] = useState<Out>(init ? { kind: "busy", text: "Je regarde les horaires TPG…" } : null);

  const run = async (dest: string, rdv: Date) => {
    setOut({ kind: "busy", text: "Je regarde les horaires TPG…" });
    const r = await planTrip(dest, rdv, from);
    setOut({ kind: "trip", r, to: dest, rdv });
  };

  useEffect(() => {
    if (!init) return;
    let live = true;
    void planTrip(init.to, init.rdv).then((r) => live && setOut({ kind: "trip", r, to: init.to, rdv: init.rdv }));
    return () => {
      live = false;
    };
  }, [init]);

  return (
    <div className="mapw">
      <div className="tile" id="tripPanel">
        <div className="t">TRAJET · TRAM, BUS, À PIED</div>
        <form
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            if (!to.trim()) return;
            void run(to, parseLocal(`${date}T${time}`));
          }}
        >
          <label className="l" htmlFor="tFrom">
            Départ
          </label>
          <input className="f" id="tFrom" value={from} onChange={(e) => setFrom(e.target.value)} placeholder={`Chez toi · ${homeSet ? st.settings.home.label : "Eaux-Vives (à régler)"}`} />
          <label className="l" htmlFor="tTo">
            Où tu vas
          </label>
          <input className="f" id="tTo" value={to} onChange={(e) => setTo(e.target.value)} placeholder="ex. Gare Cornavin, Rue du Rhône 50…" required />
          <div className="row" style={{ marginTop: 4 }}>
            <div style={{ flex: 1 }}>
              <label className="l" htmlFor="tDate">
                Jour
              </label>
              <input className="f" id="tDate" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </div>
            <div style={{ flex: 1 }}>
              <label className="l" htmlFor="tTime">
                Rdv à
              </label>
              <input className="f" id="tTime" type="time" value={time} onChange={(e) => setTime(e.target.value)} required />
            </div>
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn ok" type="submit" disabled={out?.kind === "busy"}>
              Comment j&apos;y vais ?
            </button>
            <button
              className="btn"
              type="button"
              disabled={out?.kind === "busy"}
              onClick={async () => {
                setOut({ kind: "busy", text: "Je cherche l'arrêt le plus proche…" });
                const d = await departures(from);
                setOut(d ? { kind: "deps", ...d, at: Date.now() } : { kind: "msg", title: "Départs indisponibles", text: "Les horaires TPG ne répondent pas. Réessaie dans un instant." });
              }}
            >
              Prochains départs
            </button>
          </div>
        </form>
        <div aria-live="polite">
          {out?.kind === "busy" && <p className="thinking">{out.text}</p>}
          {out?.kind === "trip" && <TripCard r={out.r} to={out.to} rdv={out.rdv} />}
          {out?.kind === "msg" && (
            <div className="card">
              <b>{out.title}</b>
              {out.text && <span className="small">{out.text}</span>}
            </div>
          )}
          {out?.kind === "deps" && (
            <div className="card">
              <span className="k">PROCHAINS DÉPARTS · {stripGe(out.station).toUpperCase()}</span>
              {out.rows.length ? (
                out.rows.map((r, i) => {
                  const d = r.dep ? new Date(r.dep) : null;
                  return (
                    <div className="dep" key={i}>
                      <span className="ln" style={{ background: lineColor(r.category, r.line) }}>
                        {r.line}
                      </span>
                      <span style={{ flex: 1 }}>{stripGe(r.to)}</span>
                      <span className="sg">
                        {d ? hm(d) : ""}
                        {r.delay ? <span style={{ color: "var(--accink)" }}> +{r.delay}</span> : null}
                      </span>
                      <span className="small muted">{d ? `${Math.max(0, Math.round((d.getTime() - out.at) / 60000))} min` : ""}</span>
                    </div>
                  );
                })
              ) : (
                <p className="empty">Aucun départ trouvé.</p>
              )}
            </div>
          )}
        </div>
      </div>
      <GenevaMap home={h} homeSet={homeSet} trip={out?.kind === "trip" ? out.r : null} />
    </div>
  );
}
