import Link from "next/link";

export default function NotFound() {
  return (
    <main id="contenu" style={{ minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div className="tile" style={{ width: "min(400px,100%)" }}>
        <h1 className="sg" style={{ margin: 0 }}>
          Page introuvable
        </h1>
        <p className="small muted" style={{ margin: 0 }}>
          Cette page n&apos;existe pas (ou plus).
        </p>
        <Link href="/" className="btn ok" style={{ alignSelf: "flex-start" }}>
          Retour à Ta journée
        </Link>
      </div>
    </main>
  );
}
