import "server-only";

import Anthropic from "@anthropic-ai/sdk";

/** Modèle choisi par Yosh. La clé ANTHROPIC_API_KEY est lue côté serveur uniquement (variable Vercel). */
export const MODEL = "claude-sonnet-5-5";
/**
 * Repli automatique activé : si le modèle refuse une demande (filtre de sécurité),
 * l'API la relance d'elle-même sur un autre modèle Claude recommandé par Anthropic.
 */
export const FALLBACK_BETA = "server-side-fallback-2026-07-01" as const;

let client: Anthropic | null = null;
export function getClaude(): Anthropic | null {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  client ??= new Anthropic({ maxRetries: 2, timeout: 60_000 });
  return client;
}

/** Texte de la réponse (ignore réflexion, blocs de repli, outils). */
export function textOf(content: { type: string; text?: string }[]): string {
  return content
    .filter((b) => b.type === "text" && typeof b.text === "string")
    .map((b) => b.text)
    .join("")
    .trim();
}
