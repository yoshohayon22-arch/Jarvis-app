"use client";
import { useFriyday } from "@/lib/friyday/store";
import { dayLabel, hm } from "@/lib/friyday/time";
import { explainTrip, lineColor } from "@/lib/friyday/trip";
import type { TripResult } from "@/lib/friyday/types";

export function WalkIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <circle cx="13" cy="4" r="2" />
      <path d="m9 21 2-6 3 3v4M7 12l3-4 4 1 2 3 3 1M10 8l-1 6" />
    </svg>
  );
}

export function TripCard({ r, to, rdv }: { r: TripResult; to: string; rdv: Date }) {
  const st = useFriyday();
  if (r.status === "blocked") {
    const end = r.blockEnd ? new Date(r.blockEnd) : null;
    return (
      <div className="card">
        <b>{r.blockLabel}</b>
        <span>
          Ça tombe pendant {r.blockLabel}
          {end ? ` (fin ${dayLabel(end)} ${hm(end)})` : ""}. Je ne calcule pas de trajet en transports à ce moment-là.
        </span>
      </div>
    );
  }
  if (r.status === "none")
    return (
      <div className="card">
        <b>Pas de trajet tram/bus trouvé</b>
        <span className="small">Vérifie l&apos;adresse (ajoute la rue et le numéro) ou essaie un nom d&apos;arrêt.</span>
      </div>
    );
  if (r.status === "error")
    return (
      <div className="card">
        <b>Horaires indisponibles</b>
        <span className="small">{r.message}</span>
      </div>
    );
  const x = explainTrip(r, rdv);
  return (
    <div className="card" style={{ gap: 10 }}>
      <span className="k">TRAJET · {to.toUpperCase()}</span>
      <b className="sg" style={{ fontSize: 22, lineHeight: 1.15 }}>
        {x.head}
      </b>
      {(r.steps ?? []).map((s, i) => (
        <div className="step" key={i}>
          {s.walk ? (
            <span className="sd w" title="à pied">
              <WalkIcon />
            </span>
          ) : (
            <span className="ln" style={{ background: lineColor(s.category, s.line) }}>
              {s.line}
            </span>
          )}
          <span style={{ fontWeight: 600, paddingTop: 4 }}>{x.lines[i]}</span>
        </div>
      ))}
      <span className="small muted">Horaires TPG en direct (transport.opendata.ch) · marge {st.settings.margin} min · à pied en pointillé (approximatif)</span>
    </div>
  );
}
