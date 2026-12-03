/**
 * Chat Friyday : UN appel à Claude par requête.
 * Le navigateur exécute lui-même les outils demandés (tool_use) et renvoie les résultats (tool_result)
 * dans la requête suivante. Le serveur ne garde rien : il porte seulement la clé API.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { FALLBACK_BETA, getClaude, MODEL } from "@/lib/server/claude";
import { guard, json, readBody } from "@/lib/server/guard";
import { SYSTEM_PROMPT, TOOL_DEFS } from "@/lib/friyday/tool-defs";

type Msg = Anthropic.Beta.Messages.BetaMessageParam;

interface Body {
  messages?: unknown;
  context?: { now?: unknown; dayStart?: unknown; dayEnd?: unknown };
}

function validMessages(m: unknown): m is Msg[] {
  if (!Array.isArray(m) || m.length === 0 || m.length > 60) return false;
  return m.every(
    (x) => x && typeof x === "object" && (x.role === "user" || x.role === "assistant") && (typeof x.content === "string" || Array.isArray(x.content)),
  ) && m[0].role === "user";
}

export async function POST(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const claude = getClaude();
  if (!claude) return json({ error: "no_key" }, 503);

  const b = await readBody<Body>(req, 400_000);
  if (!b || !validMessages(b.messages)) return json({ error: "bad_request" }, 400);
  const now = typeof b.context?.now === "string" ? b.context.now.slice(0, 80) : "";
  const ds = Number(b.context?.dayStart) || 8;
  const de = Number(b.context?.dayEnd) || 22;

  const system = `${SYSTEM_PROMPT}\n\nMaintenant : ${now} (heure de Genève). Plage horaire de Yosh : ${ds}h–${de}h.\nAgenda et mails sont encore des données d'exemple (les vrais comptes arrivent aux phases 5 et 6) ; Chabbat/fêtes, horaires TPG et fiches écoles sont réels.`;

  try {
    const res = await claude.beta.messages.create({
      model: MODEL,
      max_tokens: 4096,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      output_config: { effort: "low" },
      system,
      messages: b.messages,
      tools: [
        ...TOOL_DEFS.map((t) => ({ ...t, input_schema: t.input_schema as unknown as Anthropic.Beta.Messages.BetaTool.InputSchema })),
        {
          type: "web_search_20260209" as const,
          name: "web_search" as const,
          max_uses: 3,
          user_location: { type: "approximate" as const, city: "Genève", country: "CH", timezone: "Europe/Zurich" },
        },
      ],
    });
    return json({ content: res.content, stop_reason: res.stop_reason, model: res.model });
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status === 429) return json({ error: "rate_limited" }, 429);
    if (status === 401) return json({ error: "bad_key" }, 502);
    return json({ error: "upstream", status: status ?? null }, 502);
  }
}
