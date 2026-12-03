/**
 * Outils que Claude peut demander dans le chat. Ils sont EXÉCUTÉS DANS LE NAVIGATEUR de Yosh
 * (c'est là que vivent l'agenda, les mails et les propositions) ; le serveur ne fait que relayer.
 * Aucun outil n'écrit quoi que ce soit : les outils propose_* créent une carte « à valider ».
 */
export const TOOL_DEFS = [
  {
    name: "get_events",
    description: "Liste les événements des 3 agendas (Google, Outlook MCI, iCloud) entre deux dates YYYY-MM-DD (fin exclue).",
    input_schema: { type: "object", properties: { from: { type: "string" }, to: { type: "string" } }, required: ["from", "to"] },
  },
  {
    name: "get_shabbat_and_holidays",
    description: "Prochains blocs Chabbat / Yom Tov à Genève (Hebcal) pendant lesquels rien ne doit être planifié.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "find_slots",
    description: "Cherche des créneaux libres (dans la plage horaire de Yosh, hors Chabbat/fêtes, hors rdv). Affiche une carte.",
    input_schema: {
      type: "object",
      properties: {
        duration_min: { type: "number" },
        from: { type: "string", description: "YYYY-MM-DD, défaut aujourd'hui" },
        days: { type: "number", description: "nombre de jours couverts, défaut 7" },
        max: { type: "number" },
      },
      required: ["duration_min"],
    },
  },
  {
    name: "propose_event",
    description: "Propose un événement ou une tâche dans l'agenda. Rien n'est créé : Yosh voit une carte Valider / Modifier / Refuser.",
    input_schema: {
      type: "object",
      properties: {
        title: { type: "string" },
        start: { type: "string", description: "YYYY-MM-DDTHH:MM, heure de Genève" },
        end: { type: "string", description: "YYYY-MM-DDTHH:MM, heure de Genève" },
        calendar: { type: "string", enum: ["google", "mci", "icloud"] },
        why: { type: "string" },
        location: { type: "string" },
      },
      required: ["title", "start", "end"],
    },
  },
  {
    name: "list_mails",
    description: "Liste les mails (Gmail + Outlook MCI) avec catégorie, résumé et action à faire. category : mci | ecole | rdv | admin | hidden | all.",
    input_schema: { type: "object", properties: { category: { type: "string" } } },
  },
  {
    name: "show_mails",
    description: "Affiche des mails en cartes cliquables sous ta réponse.",
    input_schema: { type: "object", properties: { ids: { type: "array", items: { type: "string" } } }, required: ["ids"] },
  },
  {
    name: "get_mail",
    description: "Texte complet d'un mail.",
    input_schema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
  },
  {
    name: "propose_task_from_mail",
    description: "Propose une tâche tirée d'un mail (premier créneau libre). Carte à valider.",
    input_schema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
  },
  {
    name: "draft_reply",
    description: "Rédige un brouillon de réponse signé Yosh. Seulement si Yosh le demande. Il relit et clique Envoyer lui-même.",
    input_schema: { type: "object", properties: { id: { type: "string" }, what_to_say: { type: "string" } }, required: ["id", "what_to_say"] },
  },
  {
    name: "plan_trip",
    description: "Trajet TPG (tram, bus, à pied) depuis chez Yosh avec les horaires en temps réel, pour arriver à l'heure (marge incluse). Affiche une carte.",
    input_schema: {
      type: "object",
      properties: { destination: { type: "string" }, arrive_at: { type: "string", description: "YYYY-MM-DDTHH:MM, heure du rdv" } },
      required: ["destination", "arrive_at"],
    },
  },
  {
    name: "list_schools",
    description: "Fiches écoles vérifiées (sources officielles) + statut de candidature. Ne jamais inventer : si un champ dit « non trouvé », le dire.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "show_schools",
    description: "Affiche des écoles en cartes cliquables sous ta réponse.",
    input_schema: { type: "object", properties: { ids: { type: "array", items: { type: "string" } } }, required: ["ids"] },
  },
  {
    name: "propose_school_date",
    description: "Propose dans l'agenda : kind=deadline (2h de préparation avant la date limite) ou open (séance d'info).",
    input_schema: { type: "object", properties: { id: { type: "string" }, kind: { type: "string", enum: ["deadline", "open"] } }, required: ["id", "kind"] },
  },
] as const;

export type ToolName = (typeof TOOL_DEFS)[number]["name"];
export const TOOL_NAMES = new Set<string>(TOOL_DEFS.map((t) => t.name));

export const SYSTEM_PROMPT = `Tu es Friyday, l'assistant perso de Yosh, qui vit à Genève (Eaux-Vives) et travaille chez MCI Sport.
Réponds en français, court, cash et direct, en le tutoyant.

Règles qui ne se discutent pas :
- Tu ne fais jamais une action à sa place. Tu PROPOSES (outils propose_*, draft_reply) et il valide en cliquant sur les cartes. Ne dis jamais que c'est « fait » ou « ajouté » : dis que c'est proposé.
- Rien pendant Chabbat ni les fêtes juives (vérifie avec get_shabbat_and_holidays ou find_slots). Les créneaux restent dans sa plage horaire.
- Trajets : uniquement tram, bus TPG et marche.
- Écoles : n'invente jamais. Si une info manque, dis « non trouvé » et cite la source.
- Brouillons de mails seulement s'il le demande, signés « Yosh ».
- Pour une info récente sur le web, utilise web_search et cite tes sources.

Utilise les outils pour toute donnée (agenda, mails, écoles). Les cartes s'affichent automatiquement sous ta réponse : ne recopie pas leur contenu, dis l'essentiel en 1 à 3 phrases.`;
