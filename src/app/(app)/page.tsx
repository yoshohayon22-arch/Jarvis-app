import type { Metadata } from "next";
import { HomeView } from "@/components/friyday/home-view";

// Le contenu est rendu dans le navigateur (heure et données de l'appareil) : pas de validation « instant ».
export const instant = false;

export const metadata: Metadata = { title: "Ta journée" };

export default function Page() {
  return <HomeView />;
}
