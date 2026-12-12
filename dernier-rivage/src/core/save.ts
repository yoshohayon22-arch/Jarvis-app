import { CONFIG } from './config';
import { upgradeState, type GameState } from './state';

export interface SaveMeta { slot: number; savedAt: number; day: number }
interface SaveRecord extends SaveMeta { state: GameState }

const DB_NAME = 'dernier-rivage', STORE = 'sauvegardes';
const memory = new Map<number, SaveRecord>(); // repli si IndexedDB est indisponible

function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'slot' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const db = await open();
  if (!db) return undefined;
  return new Promise((resolve) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => { resolve(req.result); db.close(); };
    req.onerror = () => { resolve(undefined); db.close(); };
  });
}

/** Met à niveau une sauvegarde ancienne ; renvoie null si elle n'est pas lisible. */
function migrate(state: GameState): GameState | null {
  if (!state || typeof state.version !== 'number' || state.version > CONFIG.save.version) return null;
  return upgradeState(state);
}

export const Saves = {
  async save(slot: number, state: GameState): Promise<void> {
    const rec: SaveRecord = { slot, savedAt: Date.now(), day: Math.floor(state.time) + 1, state: JSON.parse(JSON.stringify(state)) };
    memory.set(slot, rec);
    await tx('readwrite', (s) => s.put(rec));
  },
  async load(slot: number): Promise<GameState | null> {
    const rec = ((await tx('readonly', (s) => s.get(slot))) as SaveRecord | undefined) ?? memory.get(slot);
    return rec ? migrate(rec.state) : null;
  },
  async list(): Promise<(SaveMeta | null)[]> {
    const all = ((await tx('readonly', (s) => s.getAll())) as SaveRecord[] | undefined) ?? [...memory.values()];
    return Array.from({ length: CONFIG.save.slots }, (_, i) => {
      const r = all.find((a) => a.slot === i + 1);
      return r ? { slot: r.slot, savedAt: r.savedAt, day: r.day } : null;
    });
  },
  async remove(slot: number): Promise<void> {
    memory.delete(slot);
    await tx('readwrite', (s) => s.delete(slot));
  },
};
