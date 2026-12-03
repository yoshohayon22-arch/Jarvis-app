import type { Metadata } from "next";
import { AgendaView } from "@/components/friyday/agenda-view";

// Le contenu est rendu dans le navigateur (heure et données de l'appareil) : pas de validation « instant ».
export const instant = false;

export const metadata: Metadata = { title: "Agenda" };

export default function Page() {
  return <AgendaView />;
}
