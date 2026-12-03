import type { Metadata } from "next";
import { ReglagesView } from "@/components/friyday/reglages-view";
import { isSupabaseConfigured } from "@/lib/supabase/config";

// Le contenu est rendu dans le navigateur (heure et données de l'appareil) : pas de validation « instant ».
export const instant = false;

export const metadata: Metadata = { title: "Réglages" };

export default function Page() {
  return <ReglagesView supabase={isSupabaseConfigured} />;
}
