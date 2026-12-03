import type { Metadata } from "next";
import { CarteView } from "@/components/friyday/carte-view";

// Le contenu est rendu dans le navigateur (heure et données de l'appareil) : pas de validation « instant ».
export const instant = false;

export const metadata: Metadata = { title: "Carte" };

export default function Page() {
  return <CarteView />;
}
