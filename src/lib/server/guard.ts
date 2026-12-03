import "server-only";

import { isEmailAllowed } from "@/lib/auth/allowlist";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const json = (data: unknown, init: number | ResponseInit = 200) =>
  Response.json(data, typeof init === "number" ? { status: init, headers: { "Cache-Control": "private, no-store" } } : init);

/**
 * Chaque route /api vérifie elle-même que c'est bien Yosh (compte de la liste blanche).
 * Renvoie une réponse d'erreur à retourner telle quelle, ou null si c'est OK.
 * Sans Supabase : autorisé seulement en développement local.
 */
export async function guard(): Promise<Response | null> {
  if (!isSupabaseConfigured) {
    return process.env.NODE_ENV === "production" ? json({ error: "config" }, 503) : null;
  }
  const sb = await createSupabaseServerClient();
  const { data } = await sb.auth.getClaims();
  const email = typeof data?.claims?.email === "string" ? data.claims.email : null;
  if (!email || !isEmailAllowed(email)) return json({ error: "unauthorized" }, 401);
  return null;
}

/** Petit cache mémoire (par instance serveur) pour ne pas rappeler les API publiques en boucle. */
const CACHE = new Map<string, { t: number; v: unknown }>();
export async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = CACHE.get(key);
  if (hit && Date.now() - hit.t < ttlMs) return hit.v as T;
  const v = await fn();
  CACHE.set(key, { t: Date.now(), v });
  if (CACHE.size > 500) {
    const oldest = [...CACHE.entries()].sort((a, b) => a[1].t - b[1].t).slice(0, 100);
    oldest.forEach(([k]) => CACHE.delete(k));
  }
  return v;
}

export async function fetchJson(url: string, init?: RequestInit & { timeoutMs?: number }) {
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(init?.timeoutMs ?? 12000),
    headers: { Accept: "application/json", "User-Agent": "Friyday/1.0 (assistant perso)", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function readBody<T>(req: Request, maxBytes = 300_000): Promise<T | null> {
  const txt = await req.text();
  if (txt.length > maxBytes) return null;
  try {
    return JSON.parse(txt) as T;
  } catch {
    return null;
  }
}
