import type { Metadata } from "next";
import { MailView } from "@/components/friyday/mail-view";

// Le contenu est rendu dans le navigateur (heure et données de l'appareil) : pas de validation « instant ».
export const instant = false;

export const metadata: Metadata = { title: "Mail" };

export default function Page() {
  return <MailView />;
}
