"use client";
/**
 * Coquille de Friyday : en-tête, bandeau, dock (onglets + champ de demande), chat, fenêtres.
 * Tout le contenu dépend de l'heure et des données de l'appareil : il est donc rendu
 * uniquement dans le navigateur (le serveur envoie juste un squelette).
 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { ask } from "@/lib/friyday/chat";
import { ensureLoaded, setChatOpen, useFriyday, useSyncStatus, useUI } from "@/lib/friyday/store";
import { hm, ymd } from "@/lib/friyday/time";
import { ChatSheet } from "./chat-sheet";
import { ModalRoot, ToastRoot } from "./ui";
import { toast } from "@/lib/friyday/store";

const TABS = [
  { href: "/", label: "Ta journée", icon: <path d="M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z" /> },
  { href: "/agenda", label: "Agenda", icon: <path d="M3 5h18v16H3zM3 10h18M8 3v4M16 3v4" /> },
  { href: "/mail", label: "Mail", icon: <path d="M3 5h18v14H3zM3 7l9 6 9-6" /> },
  { href: "/carte", label: "Carte", icon: <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14" /> },
  { href: "/ecoles", label: "Écoles", icon: <path d="m2 9 10-5 10 5-10 5L2 9zM6 11v5c3 2 9 2 12 0v-5" /> },
];
const TITLES: Record<string, string> = { "/agenda": "Agenda", "/mail": "Mail", "/carte": "Carte", "/ecoles": "Écoles", "/reglages": "Réglages" };

const subscribeNone = () => () => {};
const useMounted = () => useSyncExternalStore(subscribeNone, () => true, () => false);

function Ico({ children }: { children: ReactNode }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

function Clock() {
  const [, setT] = useState(0);
  useEffect(() => {
    const i = setInterval(() => setT((x) => x + 1), 30_000);
    return () => clearInterval(i);
  }, []);
  const st = useFriyday();
  const sync = useSyncStatus();
  const pend = st.proposals.filter((p) => p.status === "pending").length;
  return (
    <div className="topr">
      Genève · {hm(new Date())}
      {pend ? ` · ${pend} à valider` : ""}
      {sync === "error" ? " · hors ligne" : ""}
    </div>
  );
}

function Dock() {
  const path = usePathname();
  const { chatOpen, chatBusy } = useUI();
  const [q, setQ] = useState("");
  return (
    <nav className="dock" aria-label="Navigation et chat">
      <div className="dk-tabs">
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} className={`dkb${path === t.href ? " on" : ""}`} aria-label={t.label} title={t.label} aria-current={path === t.href ? "page" : undefined} onClick={() => window.innerWidth < 1000 && setChatOpen(false)}>
            <Ico>{t.icon}</Ico>
          </Link>
        ))}
        <button className={`dkb${chatOpen ? " on" : ""}`} aria-label={chatOpen ? "Fermer le chat" : "Ouvrir le chat"} title="Chat" aria-expanded={chatOpen} onClick={() => setChatOpen(!chatOpen)}>
          <Ico>
            <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
          </Ico>
        </button>
        <Link href="/reglages" className={`dkb${path === "/reglages" ? " on" : ""}`} aria-label="Réglages" title="Réglages" aria-current={path === "/reglages" ? "page" : undefined}>
          <Ico>
            <path d="M4 6h16M4 12h16M4 18h16" />
            <circle cx="9" cy="6" r="2" fill="#111" />
            <circle cx="15" cy="12" r="2" fill="#111" />
            <circle cx="8" cy="18" r="2" fill="#111" />
          </Ico>
        </Link>
      </div>
      <form
        className="ask"
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          const v = q.trim();
          if (!v || chatBusy) return;
          setQ("");
          void ask(v);
        }}
      >
        <label htmlFor="askIn" className="sr">
          Demande à Friyday
        </label>
        <input id="askIn" placeholder="Demande à Friyday…" enterKeyHint="send" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="send" type="submit" aria-label="Envoyer" disabled={chatBusy}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
            <path d="M12 19V5M5 12l7-7 7 7" />
          </svg>
        </button>
      </form>
    </nav>
  );
}

function Inner({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  // Première ouverture du jour → « Ta journée ».
  useEffect(() => {
    const today = ymd(new Date());
    let first = false;
    try {
      first = localStorage.getItem("friyday:lastOpen") !== JSON.stringify(today);
      localStorage.setItem("friyday:lastOpen", JSON.stringify(today));
    } catch {
      /* rien */
    }
    if (first) {
      if (path !== "/") router.replace("/");
      setTimeout(() => toast("Ta journée est prête."), 400);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <>
      <div id="app">
        <header className="top">
          <Link href="/" className="logo" style={{ color: "inherit", textDecoration: "none" }}>
            friyday<b>.</b> <small>{TITLES[path] ? `· ${TITLES[path]}` : ""}</small>
          </Link>
          <Clock />
        </header>
        <div className="banner">
          Version de travail : agenda, mails et candidatures sont encore des <b>données d&apos;exemple</b> (vrais comptes en phases 5 et 6). Déjà réels : Chabbat et fêtes (Hebcal), carte, horaires TPG en direct, fiches écoles.
        </div>
        <main id="contenu">{children}</main>
      </div>
      <ChatSheet />
      <Dock />
      <ModalRoot />
      <ToastRoot />
    </>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const mounted = useMounted();
  if (mounted) ensureLoaded();
  if (!mounted)
    return (
      <div id="app" aria-busy="true">
        <header className="top">
          <div className="logo">
            friyday<b>.</b>
          </div>
        </header>
        <p className="thinking">Chargement…</p>
      </div>
    );
  return <Inner>{children}</Inner>;
}
