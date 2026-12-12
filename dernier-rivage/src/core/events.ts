/** Bus d'événements : les modules se parlent sans s'importer entre eux. */
export interface GameEvents {
  thought: { text: string; key?: string };
  alert: { text: string; level: 'info' | 'danger' };
  itemPicked: { item: string };
  consumed: { item: string };
  fireLit: { id: number };
  fireOut: { id: number; cause: 'pluie' | 'bois' };
  weatherChanged: { kind: string };
  died: { cause: string };
  respawned: Record<string, never>;
  slept: { hours: number };
  footstep: { ground: 'sable' | 'herbe' | 'roche' | 'eau'; run: boolean };
  splash: Record<string, never>;
  journal: { text: string };
  toolBroke: { tool: string };
  rotted: { item: string; where: 'sac' | 'réserve' };
  built: { type: string };
  cooked: { item: string; burnt: boolean };
  /** Bolt bipe ; le texte est la traduction affichée par la montre */
  bolt: { text: string; mood: 'content' | 'curieux' | 'inquiet' | 'triste' | 'alerte' };
  boltScan: Record<string, never>;
  boltAwake: Record<string, never>;
  planLearned: { id: string; nom: string };
}

type Handler<T> = (payload: T) => void;

export class EventBus {
  private handlers = new Map<string, Handler<never>[]>();

  on<K extends keyof GameEvents>(name: K, fn: Handler<GameEvents[K]>): void {
    const list = this.handlers.get(name) ?? [];
    list.push(fn as Handler<never>);
    this.handlers.set(name, list);
  }

  emit<K extends keyof GameEvents>(name: K, payload: GameEvents[K]): void {
    for (const fn of this.handlers.get(name) ?? []) (fn as Handler<GameEvents[K]>)(payload);
  }
}
