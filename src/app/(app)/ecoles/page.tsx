import type { Metadata } from "next";
import { EcolesView } from "@/components/friyday/ecoles-view";

// Le contenu est rendu dans le navigateur (heure et données de l'appareil) : pas de validation « instant ».
export const instant = false;

export const metadata: Metadata = { title: "Écoles" };

export default function Page() {
  return <EcolesView />;
}
