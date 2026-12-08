# Friyday

Agent personnel privé (un seul utilisateur), en français, pensé pour l'iPad : agenda, mails, trajets TPG à Genève, suivi des candidatures d'écoles, et un chat qui **propose** sans jamais agir sans validation.

- **Stack** : Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Supabase (Postgres + RLS + Auth Google) · API Claude (côté serveur uniquement) · PWA.
- **Mise en ligne** : voir [`docs/MISE-EN-LIGNE.md`](docs/MISE-EN-LIGNE.md).

## Développement local

```bash
npm install
cp .env.example .env.local   # puis remplis les valeurs (sans Supabase : « mode local » ; sans clé Claude : chat « mode simple »)
npm run dev                  # http://localhost:3000
```

## Organisation

| Dossier | Contenu |
|---|---|
| `src/app/(app)/*` | Pages : Ta journée, Agenda, Mail, Carte, Écoles, Réglages |
| `src/app/api/chat` | Chat Claude (la clé ne quitte jamais le serveur ; les outils s'exécutent dans le navigateur) |
| `src/app/api/transport`, `api/geocode` | Horaires TPG (transport.opendata.ch) et adresses (swisstopo, OpenStreetMap en secours) |
| `src/app/api/ai` | Brouillons de réponse et recherche dans les mails |
| `src/lib/friyday` | Données, logique (créneaux libres, Chabbat, tri des mails), état et synchro Supabase |
| `src/components/friyday` | Interface |
| `src/proxy.ts` | Session Supabase + liste blanche (un seul compte autorisé) |
| `supabase/migrations` | SQL à exécuter dans Supabase |
| `legacy/` | Ancien prototype (archivé, non utilisé) |

## Règles du projet

- **Aucune action d'écriture** (envoi de mail, création d'événement) sans un clic de validation.
- Clés et jetons uniquement dans les variables d'environnement Vercel ou chiffrés en base — jamais dans le code ni sur GitHub.
- Chabbat et Yom Tov (Hebcal, Genève) bloquent l'agenda.
- Écoles : jamais d'information inventée ; « non trouvé » si une donnée manque, avec les sources.

## Autre projet du dépôt

- [`sunset-city/`](sunset-city/) — jeu de braquage cartoon 3D dans le navigateur (projet indépendant, voir son README).
