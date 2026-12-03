/**
 * Petites tâches IA ponctuelles :
 * - draft  : brouillon de réponse à un mail (signé « Yosh », jamais envoyé ici)
 * - search : recherche en langage naturel dans les mails → liste d'id
 */
import { FALLBACK_BETA, getClaude, MODEL, textOf } from "@/lib/server/claude";
import { guard, json, readBody } from "@/lib/server/guard";

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

export async function POST(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const claude = getClaude();
  if (!claude) return json({ error: "no_key" }, 503);
  const b = await readBody<Record<string, unknown>>(req, 100_000);
  if (!b) return json({ error: "bad_request" }, 400);

  const ask = async (prompt: string, maxTokens = 1500) => {
    const r = await claude.beta.messages.create({
      model: MODEL,
      max_tokens: maxTokens,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      output_config: { effort: "low" },
      messages: [{ role: "user", content: prompt }],
    });
    if (r.stop_reason === "refusal") return "";
    return textOf(r.content as { type: string; text?: string }[]);
  };

  try {
    if (b.task === "draft") {
      const from = str(b.from, 200);
      const body = str(b.body, 20_000);
      const want = str(b.want, 2000);
      if (!body || !want) return json({ error: "bad_request" }, 400);
      const text = await ask(
        `Rédige une réponse courte en français à ce mail. Ton naturel et direct ; tutoie seulement si le mail tutoie.
Ce que Yosh veut dire : « ${want} ».
Signe exactement « Yosh ». Ne renvoie QUE le texte du mail, sans objet ni commentaire.

Mail de ${from} :
"""
${body}
"""`,
      );
      return json({ text });
    }
    if (b.task === "search") {
      const q = str(b.q, 300);
      const index = Array.isArray(b.index) ? b.index.slice(0, 300) : [];
      if (!q) return json({ error: "bad_request" }, 400);
      const out = await ask(
        `Voici des mails (JSON). Renvoie UNIQUEMENT un tableau JSON des "id" qui répondent à la recherche « ${q} », du plus pertinent au moins pertinent. Tableau vide si rien.\n${JSON.stringify(index)}`,
        800,
      );
      const m = out.match(/\[[\s\S]*\]/);
      let ids: string[] = [];
      try {
        ids = m ? (JSON.parse(m[0]) as unknown[]).filter((x): x is string => typeof x === "string") : [];
      } catch {
        ids = [];
      }
      return json({ ids });
    }
    return json({ error: "bad_request" }, 400);
  } catch (e) {
    const status = (e as { status?: number }).status;
    return json({ error: status === 429 ? "rate_limited" : "upstream" }, status === 429 ? 429 : 502);
  }
}
