// Découverte automatique des missions : tout dossier src/missions/<id>/ qui contient
// un mission.json et un mission.ts est disponible, sans toucher au moteur.
// Les scripts sont chargés à la demande (un fichier JS par mission).

import type { MissionData, MissionModule } from './types';

const datas = import.meta.glob<MissionData>('./*/mission.json', { eager: true, import: 'default' });
const modules = import.meta.glob<MissionModule>('./*/mission.ts', { import: 'default' });

export function listMissions(): MissionData[] {
  return Object.values(datas).sort((a, b) => a.order - b.order);
}

export function missionData(id: string): MissionData {
  const d = Object.values(datas).find((m) => m.id === id);
  if (!d) throw new Error(`Mission inconnue : ${id}`);
  return d;
}

export async function loadMissionModule(id: string): Promise<MissionModule> {
  const loader = modules[`./${id}/mission.ts`];
  if (!loader) throw new Error(`Script de mission manquant : ${id}/mission.ts`);
  return loader();
}
