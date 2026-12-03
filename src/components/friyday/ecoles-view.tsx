"use client";
import { useEffect, useRef, useState } from "react";
import { NF, SCHOOLS, shortSchool } from "@/lib/friyday/data";
import { proposeSchool } from "@/lib/friyday/actions";
import { chf, fmtPrice, overBudget, safeUrl, schoolDeadlines, scoreCol } from "@/lib/friyday/logic";
import { appStatus, closeModal, getState, openModal, propose, toast, useFriyday } from "@/lib/friyday/store";
import { fullDay, localIso } from "@/lib/friyday/time";
import { APP_STATUSES, type AppStatus, type School } from "@/lib/friyday/types";

const sorted = () => SCHOOLS.slice().sort((a, b) => (b.note || 0) - (a.note || 0));

/* ---------- fiche ---------- */
function Sheet({ s }: { s: School }) {
  const row = (k: string, v: unknown) => (
    <>
      <dt>{k}</dt>
      <dd>{v == null || v === "" ? NF : String(v)}</dd>
    </>
  );
  return (
    <>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <span className="pill p-ecole">
          {s.pays} · {s.ville}
        </span>
        <span className="note" style={{ fontSize: 36, color: scoreCol(s.note) }}>
          {s.note}
          <small>/10</small>
        </span>
      </div>
      <h2 className="sg" style={{ margin: 0, lineHeight: 1.1 }}>
        {s.programme}
      </h2>
      <b className="small muted">{s.ecole}</b>
      <dl className="kv">
        {row("Format", s.format)}
        {row("Domaine", s.domaine)}
        {row("Langue", s.langue)}
        {row("Durée", s.duree)}
        {row("Prix", s.prix)}
        {row("≈ CHF", s.prix_chf_an != null ? `${chf(s.prix_chf_an)} CHF` : NF)}
        {row("Admission", s.admission)}
        {row("Stages", s.stages)}
        {row("Débouchés", s.debouches)}
        {row("Date limite", s.date_limite)}
        {row("Portes ouvertes", s.portes_ouvertes)}
        {row("Pourquoi cette note", s.raison_note)}
      </dl>
      <p className="small" style={{ margin: 0 }}>
        <b>Sources officielles</b> (vérifié le {s.verifie_le})
        {(s.sources ?? []).filter((u) => safeUrl(u)).length ? (
          (s.sources ?? [])
            .filter((u) => safeUrl(u))
            .map((u) => (
              <span key={u}>
                <br />
                <a href={u} target="_blank" rel="noopener noreferrer">
                  {u.replace(/^https:\/\/(www\.)?/, "").slice(0, 60)}
                </a>
              </span>
            ))
        ) : (
          <>
            <br />
            {NF}
          </>
        )}
      </p>
      <div className="row">
        {safeUrl(s.lien) && (
          <a className="btn" href={s.lien} target="_blank" rel="noopener noreferrer">
            Site du programme
          </a>
        )}
        <button
          className="btn ok"
          onClick={() => {
            closeModal();
            proposeSchool(s, "prep");
          }}
        >
          Bloquer 2h pour le dossier
        </button>
        <button className="btn" onClick={closeModal}>
          Fermer
        </button>
      </div>
    </>
  );
}
export const schoolSheet = (s: School) => openModal(() => <Sheet s={s} />);

function Compare() {
  const st = useFriyday();
  return (
    <>
      <h2 className="sg" style={{ margin: 0 }}>
        Comparatif
      </h2>
      <div className="scroll">
        <table className="cmp">
          <thead>
            <tr>
              <th>Note</th>
              <th>Programme</th>
              <th>Pays</th>
              <th>Format</th>
              <th>Langue</th>
              <th>≈ CHF</th>
              <th>Date limite</th>
              <th>Suivi</th>
            </tr>
          </thead>
          <tbody>
            {sorted().map((s) => (
              <tr key={s.id}>
                <td className="sg" style={{ fontWeight: 700, fontSize: 20, color: scoreCol(s.note) }}>
                  {s.note}
                </td>
                <td>
                  <b>{s.programme}</b>
                  <br />
                  <span className="small muted">{shortSchool(s)}</span>
                </td>
                <td>{s.pays}</td>
                <td>{s.format}</td>
                <td>{s.langue}</td>
                <td style={overBudget(s, st.settings) ? { color: "var(--accink)", fontWeight: 700 } : undefined}>{s.prix_chf_an != null ? chf(s.prix_chf_an) : NF}</td>
                <td>{s.date_limite_iso ?? NF}</td>
                <td>{appStatus(s.id, st)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        ≈ CHF : par an pour les bachelors, prix total pour les cours courts.
      </p>
      <div className="row">
        <button className="btn" onClick={closeModal}>
          Fermer
        </button>
      </div>
    </>
  );
}

/* ---------- slides + export PDF ---------- */
function slideRows(s: School): [string, string][] {
  return [
    ["Prix", s.prix],
    ["Langue", s.langue],
    ["Durée", s.duree],
    ["Admission", s.admission],
    ["Stages", s.stages],
    ["Date limite", s.date_limite],
    ["Source", `${(s.sources ?? [s.lien])[0]} (vérifié le ${s.verifie_le})`],
  ];
}

async function exportPdf() {
  const { jsPDF } = await import("jspdf");
  const rentree = getState().settings.crit.rentree;
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const W = 842;
  const H = 595;
  // Les polices de base du PDF ne connaissent que le Latin-1 : on remplace les signes typographiques.
  const t = (s: unknown) =>
    String(s ?? NF)
      .replace(/≈/g, "env.")
      .replace(/[–—]/g, "-")
      .replace(/[‘’]/g, "'")
      .replace(/[“”«»]/g, '"')
      .replace(/·/g, "-")
      .replace(/[^\x00-\xFF]/g, "");
  const bg = () => {
    doc.setFillColor(17, 17, 17);
    doc.rect(0, 0, W, H, "F");
  };
  const data = sorted();
  bg();
  doc.setTextColor(255, 77, 46);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(t(`COMPARATIF - RENTREE ${String(rentree).toUpperCase()}`), 40, 50);
  doc.setTextColor(255);
  doc.setFontSize(30);
  doc.text(t(`${data.length} programmes, aucun parfait.`), 40, 90);
  let y = 130;
  doc.setFontSize(10);
  doc.setTextColor(170);
  ["Note", "Programme", "Pays", "CHF env.", "Langue", "Date limite"].forEach((h, i) => doc.text(h, [40, 90, 470, 560, 630, 730][i], y));
  for (const s of data) {
    y += 52;
    doc.setTextColor(255);
    doc.setFontSize(18);
    doc.text(t(s.note), 40, y);
    doc.setFontSize(10);
    doc.text(doc.splitTextToSize(t(s.programme), 360).slice(0, 2), 90, y - 6);
    doc.setTextColor(170);
    doc.text(t(shortSchool(s)), 90, y + 16);
    doc.setTextColor(255);
    doc.text(t(s.pays), 470, y);
    doc.text(t(s.prix_chf_an ?? NF), 560, y);
    doc.text(doc.splitTextToSize(t(s.langue), 90).slice(0, 2), 630, y);
    doc.text(t(s.date_limite_iso ?? NF), 730, y);
  }
  data.forEach((s, i) => {
    doc.addPage();
    bg();
    doc.setFont("helvetica", "bold");
    doc.setTextColor(255, 77, 46);
    doc.setFontSize(11);
    doc.text(t(`${i + 1} / ${data.length} - ${s.pays.toUpperCase()}`), 40, 50);
    doc.setTextColor(255);
    doc.setFontSize(40);
    doc.text(t(`${s.note}/10`), W - 40, 60, { align: "right" });
    doc.setFontSize(24);
    const tl = doc.splitTextToSize(t(s.programme), 620);
    doc.text(tl, 40, 92);
    let yy = 92 + tl.length * 26;
    doc.setFontSize(12);
    doc.setTextColor(170);
    doc.text(t(`${s.ecole} · ${s.ville}, ${s.pays}`), 40, yy);
    yy += 26;
    for (const [k, v] of [["Note", `${s.note}/10 · ${s.raison_note}`] as [string, string], ...slideRows(s)]) {
      doc.setFont("helvetica", "bold");
      doc.setTextColor(170);
      doc.setFontSize(10);
      doc.text(t(k), 40, yy);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(255);
      const ls = doc.splitTextToSize(t(v), 640).slice(0, 4);
      doc.text(ls, 150, yy);
      yy += ls.length * 13 + 9;
    }
  });
  doc.save("friyday-ecoles.pdf");
  toast("PDF prêt.");
}

function Deck({ onClose }: { onClose: () => void }) {
  const st = useFriyday();
  const data = sorted();
  const sc = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const [cur, setCur] = useState(0);
  const n = data.length + 1;
  const go = (k: number) => {
    const el = sc.current;
    if (el) el.scrollTo({ left: (Math.round(el.scrollLeft / el.clientWidth) + k) * el.clientWidth, behavior: "smooth" });
  };
  useEffect(() => {
    closeBtn.current?.focus();
    const kh = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", kh);
    return () => document.removeEventListener("keydown", kh);
  }, [onClose]);
  return (
    <div className="deck" role="dialog" aria-label="Slides écoles" aria-modal="true">
      <div className="row" style={{ padding: "12px 16px", justifyContent: "space-between" }}>
        <b className="sg" style={{ color: "#fff", fontSize: 18 }}>
          friyday<span style={{ color: "var(--acc)" }}>.</span> écoles
        </b>
        <div className="row">
          <span className="small" style={{ color: "#aaa" }}>
            {cur + 1} / {n}
          </span>
          <button className="btn sm" onClick={() => go(-1)} aria-label="Slide précédente">
            ‹
          </button>
          <button className="btn sm" onClick={() => go(1)} aria-label="Slide suivante">
            ›
          </button>
          <button className="btn ok sm" onClick={() => void exportPdf()}>
            Exporter en PDF
          </button>
          <button className="btn sm" ref={closeBtn} onClick={onClose}>
            Fermer
          </button>
        </div>
      </div>
      <div className="slides" ref={sc} onScroll={(e) => setCur(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        <section className="slide">
          <span style={{ color: "var(--acc)", fontWeight: 800 }}>COMPARATIF · RENTRÉE {String(st.settings.crit.rentree).toUpperCase()}</span>
          <h2>{data.length} programmes, aucun parfait.</h2>
          <div className="scroll">
            <table className="cmp" style={{ color: "#fff" }}>
              <thead>
                <tr>
                  {["Note", "Programme", "Pays", "≈ CHF", "Langue", "Date limite"].map((h) => (
                    <th key={h} style={{ color: "#aaa" }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.map((s) => (
                  <tr key={s.id}>
                    <td className="sg" style={{ fontSize: 24, fontWeight: 700 }}>
                      {s.note}
                    </td>
                    <td>
                      <b>{s.programme}</b>
                      <br />
                      <span style={{ color: "#aaa" }}>{shortSchool(s)}</span>
                    </td>
                    <td>{s.pays}</td>
                    <td>{s.prix_chf_an != null ? chf(s.prix_chf_an) : NF}</td>
                    <td>{s.langue}</td>
                    <td>{s.date_limite_iso ?? NF}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        {data.map((s, i) => (
          <section className="slide" key={s.id}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span style={{ color: "var(--acc)", fontWeight: 800 }}>
                {i + 1} / {data.length} · {s.pays.toUpperCase()}
              </span>
              <span className="note" style={{ color: "#fff" }}>
                {s.note}
                <small style={{ color: "#aaa" }}>/10</small>
              </span>
            </div>
            <h2>{s.programme}</h2>
            <b style={{ color: "#aaa" }}>
              {s.ecole} · {s.ville}, {s.pays}
            </b>
            <dl className="kv" style={{ fontSize: 16 }}>
              {slideRows(s).map(([k, v]) => (
                <span key={k} style={{ display: "contents" }}>
                  <dt style={{ color: "#aaa" }}>{k}</dt>
                  <dd>{v || NF}</dd>
                </span>
              ))}
            </dl>
            <p style={{ margin: 0, fontWeight: 700, color: "#FFD9CF" }}>{s.raison_note}</p>
          </section>
        ))}
      </div>
    </div>
  );
}

export function EcolesView() {
  const st = useFriyday();
  const [deck, setDeck] = useState(false);
  const c = st.settings.crit;
  const dl = schoolDeadlines();
  return (
    <>
      <div className="toolbar">
        <b className="sg" style={{ fontSize: 26 }}>
          Écoles · rentrée {c.rentree}
        </b>
        <span style={{ flex: 1 }} />
        <button className="btn" onClick={() => openModal(() => <Compare />, true)}>
          Comparer
        </button>
        <button className="btn ok" onClick={() => setDeck(true)}>
          Slides
        </button>
      </div>
      <div className="tile" style={{ marginBottom: 14 }}>
        <div className="t">
          <span>CE QUE JE CHERCHE (MODIFIABLE DANS RÉGLAGES)</span>
        </div>
        <p className="small" style={{ margin: 0, fontWeight: 600 }}>
          {c.domaines} · {c.formats} · {c.pays} · {c.langues} · budget max {chf(c.budget)} CHF/an
        </p>
        <p className="small" style={{ margin: 0, fontWeight: 700, color: "var(--accink)" }}>
          Franchement : aucun programme ne coche tout. Les bachelors suisses sont pas chers et en français mais surtout sport/management, peu de data. Le vrai sport + data, c&apos;est des certificats courts en ligne, ou Reichman (Israël) mais trop cher.
        </p>
      </div>
      {dl.length > 0 && (
        <div className="tile" style={{ marginBottom: 14 }}>
          <div className="t">
            <span>DATES À VENIR</span>
          </div>
          {dl.slice(0, 5).map((x) => (
            <div key={x.label} className="row" style={{ justifyContent: "space-between" }}>
              <span>
                <b className="sg" style={{ color: "var(--accink)" }}>
                  J-{x.days}
                </b>{" "}
                · {x.label} · {fullDay(x.date)}
              </span>
              <button className="btn sm" onClick={() => proposeSchool(x.s, x.kind === "open" ? "open" : "deadline")}>
                Proposer dans l&apos;agenda
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="sgrid">
        {sorted().map((s) => {
          const stt = appStatus(s.id, st);
          const over = overBudget(s, st.settings);
          return (
            <div className="tile" style={{ gap: 10 }} key={s.id}>
              <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                <span className={`pill p-${s.pays === "Suisse" ? "ecole" : s.pays === "Israël" ? "rdv" : "admin"}`}>
                  {s.pays} · {s.format}
                </span>
                <span className="note" style={{ color: scoreCol(s.note) }}>
                  {s.note}
                  <small>/10</small>
                </span>
              </div>
              <b className="sg" style={{ fontSize: 19, lineHeight: 1.15 }}>
                {s.programme}
              </b>
              <span className="small muted" style={{ fontWeight: 700 }}>
                {s.ecole} · {s.ville}
              </span>
              <dl className="kv">
                <dt>Prix</dt>
                <dd style={over ? { color: "var(--accink)" } : undefined}>
                  {fmtPrice(s)}
                  {over ? " · hors budget" : ""}
                </dd>
                <dt>Langue</dt>
                <dd>{s.langue}</dd>
                <dt>Date limite</dt>
                <dd>{s.date_limite}</dd>
              </dl>
              <p className="small" style={{ margin: 0, fontWeight: 600 }}>
                {s.raison_note}
              </p>
              <div className="row">
                <label className="sr" htmlFor={`as-${s.id}`}>
                  Suivi
                </label>
                <select
                  className="f"
                  style={{ minHeight: 40, width: "auto", flex: 1 }}
                  id={`as-${s.id}`}
                  value={stt}
                  onChange={(e) => {
                    const want = e.target.value as AppStatus;
                    propose({ kind: "status", schoolId: s.id, newStatus: want, title: `Suivi ${shortSchool(s)} → ${want}`, start: localIso(new Date()), end: localIso(new Date()) });
                    toast("Changement de suivi proposé : valide-le dans « À valider ».");
                  }}
                >
                  {APP_STATUSES.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                <button className="btn sm" onClick={() => schoolSheet(s)}>
                  Fiche
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <p className="small muted" style={{ marginTop: 12 }}>
        Sources : sites et PDF officiels, vérifiés le {SCHOOLS[0]?.verifie_le}. « non trouvé » = l&apos;info n&apos;est pas publiée, je n&apos;invente rien. Conversions en CHF approximatives (taux estimés).
      </p>
      {deck && <Deck onClose={() => setDeck(false)} />}
    </>
  );
}
