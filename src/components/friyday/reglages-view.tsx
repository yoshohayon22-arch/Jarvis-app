"use client";
import { useState } from "react";
import { geocode } from "@/lib/friyday/actions";
import { closeModal, openModal, resetAll, setSettings, toast, useFriyday, useSyncStatus } from "@/lib/friyday/store";
import type { GeoHit, Settings } from "@/lib/friyday/types";

const CRIT: [keyof Settings["crit"], string][] = [
  ["domaines", "Domaines"],
  ["formats", "Formats"],
  ["pays", "Pays"],
  ["langues", "Langues"],
  ["rentree", "Rentrée"],
];

export function ReglagesView({ supabase }: { supabase: boolean }) {
  const st = useFriyday();
  const sync = useSyncStatus();
  const s = st.settings;
  const homeSet = s.home.lat != null;
  const [addr, setAddr] = useState(homeSet ? s.home.label : "");
  const [hits, setHits] = useState<GeoHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [ds, setDs] = useState(String(s.dayStart));
  const [de, setDe] = useState(String(s.dayEnd));

  const conn: [string, string][] = [
    ["Google Agenda + Gmail", "phases 5–6 (connexion Google)"],
    ["Outlook MCI Sport", "phases 5–6 (connexion Microsoft, si MCI l'autorise)"],
    ["iCloud", "phase 5 (mot de passe d'app Apple)"],
    ["Horaires TPG", "en direct (transport.opendata.ch)"],
    ["IA (chat)", "Claude, via la clé Anthropic du serveur"],
    ["Sauvegarde", supabase ? (sync === "ok" ? "synchronisée (Supabase)" : sync === "error" ? "erreur de synchro : données gardées sur l'appareil" : "Supabase") : "sur cet appareil seulement (mode local)"],
  ];

  return (
    <div className="set">
      <div className="tile">
        <div className="t">
          <span>ADRESSE DE DÉPART (CHEZ TOI)</span>
        </div>
        <p className="small" style={{ margin: 0, fontWeight: 600 }}>
          {homeSet ? (
            <>
              Enregistrée : <b>{s.home.label}</b>
            </>
          ) : (
            "Pas encore saisie. Je pars du centre des Eaux-Vives en attendant."
          )}
        </p>
        <form
          className="row"
          style={{ flexWrap: "nowrap" }}
          onSubmit={async (e) => {
            e.preventDefault();
            if (!addr.trim()) return;
            setBusy(true);
            setErr("");
            const r = await geocode(addr);
            setBusy(false);
            if (!r) setErr("La recherche d'adresse ne répond pas. Réessaie.");
            setHits(r);
          }}
        >
          <label className="sr" htmlFor="hAddr">
            Adresse
          </label>
          <input className="f" id="hAddr" placeholder="Rue et numéro, Eaux-Vives" value={addr} onChange={(e) => setAddr(e.target.value)} />
          <button className="btn ok" type="submit" disabled={busy}>
            {busy ? "…" : "Chercher"}
          </button>
        </form>
        {err && <p className="small">{err}</p>}
        {hits &&
          (hits.length ? (
            <div>
              <span className="k">C&apos;EST LAQUELLE ?</span>
              {hits.map((h) => (
                <button
                  key={`${h.lat},${h.lon}`}
                  className="btn"
                  style={{ width: "100%", justifyContent: "flex-start", marginTop: 6, whiteSpace: "normal", textAlign: "left" }}
                  onClick={() => {
                    setSettings({ home: { label: h.label, lat: h.lat, lon: h.lon } });
                    setAddr(h.label);
                    setHits(null);
                    toast("Adresse enregistrée.");
                  }}
                >
                  {h.label}
                </button>
              ))}
            </div>
          ) : (
            <p className="empty">Rien trouvé. Essaie « Rue X 12, 1207 Genève ».</p>
          ))}
        <p className="small muted" style={{ margin: 0 }}>
          {supabase ? "Gardée dans ta base privée (accès réservé à ton compte), jamais dans le code." : "Gardée sur cet appareil, jamais dans le code."}
        </p>
      </div>

      <div className="tile">
        <div className="t">
          <span>TRAJETS & AGENDA</span>
        </div>
        <label className="l" htmlFor="rMg">
          Marge avant un rdv (min)
        </label>
        <input
          className="f"
          type="number"
          min={0}
          max={30}
          id="rMg"
          defaultValue={s.margin}
          onChange={(e) => {
            const v = Math.max(0, Math.min(30, Number(e.target.value) || 0));
            setSettings({ margin: v });
          }}
        />
        <div className="row">
          <div style={{ flex: 1 }}>
            <label className="l" htmlFor="rDs">
              Journée de
            </label>
            <input className="f" type="number" min={5} max={12} id="rDs" value={ds} onChange={(e) => setDs(e.target.value)} />
          </div>
          <div style={{ flex: 1 }}>
            <label className="l" htmlFor="rDe">
              à
            </label>
            <input className="f" type="number" min={16} max={24} id="rDe" value={de} onChange={(e) => setDe(e.target.value)} />
          </div>
        </div>
        <button
          className="btn sm"
          style={{ alignSelf: "flex-start" }}
          onClick={() => {
            const a = Number(ds);
            const b = Number(de);
            if (a >= 5 && b <= 24 && a < b) {
              setSettings({ dayStart: a, dayEnd: b });
              toast(`Plage : ${a}h–${b}h`);
            } else toast("Plage invalide.");
          }}
        >
          Enregistrer la plage
        </button>
      </div>

      <div className="tile" style={{ gridColumn: "1 / -1" }}>
        <div className="t">
          <span>CRITÈRES ÉCOLES</span>
        </div>
        {CRIT.map(([k, label]) => (
          <span key={k} style={{ display: "contents" }}>
            <label className="l" htmlFor={`c-${k}`}>
              {label}
            </label>
            <input className="f" id={`c-${k}`} defaultValue={String(s.crit[k])} onBlur={(e) => e.target.value !== String(s.crit[k]) && (setSettings({ crit: { ...s.crit, [k]: e.target.value } }), toast("Critère enregistré."))} />
          </span>
        ))}
        <label className="l" htmlFor="c-budget">
          Budget max (CHF/an)
        </label>
        <input
          className="f"
          type="number"
          id="c-budget"
          defaultValue={s.crit.budget}
          onBlur={(e) => Number(e.target.value) !== s.crit.budget && (setSettings({ crit: { ...s.crit, budget: Number(e.target.value) || 0 } }), toast("Budget enregistré."))}
        />
        <p className="small muted" style={{ margin: 0 }}>
          Les notes /10 actuelles ont été calculées avec ces critères. À la phase 7, je pourrai relancer la recherche quand tu les changes.
        </p>
      </div>

      <div className="tile">
        <div className="t">
          <span>CONNEXIONS</span>
        </div>
        {conn.map(([a, b]) => (
          <div key={a} className="row" style={{ justifyContent: "space-between", borderBottom: "1px solid var(--line)", padding: "6px 0" }}>
            <b>{a}</b>
            <span className="small muted" style={{ fontWeight: 700 }}>
              {b}
            </span>
          </div>
        ))}
        {supabase && (
          <form method="post" action="/auth/deconnexion" style={{ marginTop: 6 }}>
            <button className="btn sm" type="submit">
              Se déconnecter
            </button>
          </form>
        )}
      </div>

      <div className="tile">
        <div className="t">
          <span>REMISE À ZÉRO</span>
        </div>
        <p className="small" style={{ margin: 0 }}>
          Effacer propositions, tâches créées, suivis, chat et réglages.
        </p>
        <button
          className="btn"
          style={{ alignSelf: "flex-start" }}
          onClick={() =>
            openModal(() => (
              <>
                <h2 className="sg" style={{ margin: 0 }}>
                  Tout effacer ?
                </h2>
                <p style={{ margin: 0 }}>Propositions, tâches, suivis, chat et réglages.</p>
                <div className="row">
                  <button
                    className="btn ok"
                    onClick={() => {
                      resetAll();
                      closeModal();
                      toast("Tout est remis à zéro.");
                    }}
                  >
                    Oui, effacer
                  </button>
                  <button className="btn" onClick={closeModal}>
                    Annuler
                  </button>
                </div>
              </>
            ))
          }
        >
          Tout remettre à zéro
        </button>
      </div>
    </div>
  );
}
