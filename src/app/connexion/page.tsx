import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginCard } from "@/components/login-card";

export const metadata: Metadata = { title: "Connexion" };

export default function LoginPage() {
  return (
    <main id="contenu" style={{ minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <Suspense fallback={<div className="tile" style={{ width: "min(400px,100%)", height: 220 }} aria-hidden />}>
        <LoginCard />
      </Suspense>
    </main>
  );
}
