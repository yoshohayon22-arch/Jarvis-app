import type { MissionDef, MissionLines } from '../missions/types';

/**
 * Répliques génériques de Tony (jalon 8) : une mission n'écrit que celles qui lui sont propres
 * (au minimum `intro`), les autres viennent d'ici. `{lieu}` est remplacé par `mission.place`.
 * `{pad|clavier}` est remplacé par la touche du périphérique utilisé (voir `HeistHUD`).
 */
export const DEFAULT_LINES: MissionLines = {
  intro: [],
  replay: ['Encore un tour ? Tout a été remis en place. Les assurances, c\'est magique.'],
  disguise: [
    'Il fait jour : enfile ça. Lunettes et moustache, ta propre mère ne te reconnaîtrait pas.',
    'Déguisé, tu es un client comme un autre. Mais l\'arrière-boutique, c\'est interdit.',
  ],
  disguiseNight: ['Le déguisement ? Gardé dans la camionnette. Reviens me voir de jour si tu en as besoin.'],
  recognized: ['Aïe, on t\'a reconnu ! Sans déguisement, de jour, ta tête est trop connue.'],
  nearShop: ['Tu y es. Regarde bien avant d\'agir : où regardent les caméras, où passent les gardes.'],
  nightClosed: ['C\'est fermé : passe par derrière. Le boîtier d\'alarme est près de la porte de service.'],
  alarmBox: ['Le boîtier ! Je te guide : coupe d\'abord la LIGNE DU COMMISSARIAT, puis la SIRÈNE. Pas les autres !'],
  alarmCut: ['Alarme coupée. Les flics ne seront pas prévenus… tant qu\'on ne te voit pas.'],
  wrongWire: ['Pas celui-là !! Ça sonne au commissariat, file !'],
  doorOpen: ['Porte ouverte. À toi de jouer.'],
  doorRefused: ['Pas tant que l\'alarme est branchée, gamin. Coupe les fils du boîtier d\'abord.'],
  doorFar: ['Approche-toi de la porte de service, je ne vois rien d\'ici.'],
  safe: ['Le coffre ! Tourne doucement la molette et écoute les déclics.'],
  safeOpen: ['Ça y est ! Prends ça et sors de là. Direction la planque, le Moonlight Jazz.'],
  showcase: ['Belle pièce. Les bonus, c\'est bien, mais n\'oublie pas pourquoi on est là.'],
  camerasCut: ['Caméras coupées pour trente secondes. Après, elles se rallument.'],
  camerasBack: ['Attention, les caméras se rallument !'],
  diversionDay: ['Je fais un petit numéro devant la vitrine. Ils vont tous regarder dehors.'],
  diversionNight: ['Je fais du bruit de l\'autre côté. Ils vont aller voir.'],
  scan: ['Je capte leurs radios : je te montre les gardes sur la carte.'],
  busy: ['Doucement, je recharge !'],
  police: ['L\'alarme est partie au commissariat ! Deux étoiles : sème les flics avant de rentrer à la planque.'],
  hideoutHot: ['Pas ici, t\'es suivi ! Sème d\'abord les flics, je ne veux pas de bleus devant le club.'],
  busted: ['Les flics t\'ont coincé… On recommencera, et plus finement cette fois.'],
  caught: ['Le garde t\'a sorti avec le butin… c\'est fichu pour aujourd\'hui. On recommence quand tu veux.'],
  gone: ['Pas maintenant, Johnny : la cible n\'est pas là. Reviens à la bonne heure.'],
  missed: ['Trop tard, Johnny : la cible a filé. On en reparle à la planque.'],
  home: ['Bien joué, Johnny. Regarde-moi cette une !'],
  harlow: ['Inspecteur Frank Harlow, 1er district. Drôle d\'endroit pour une promenade, non ?'],
  harlowHint: ['L\'inspecteur Harlow traîne devant {lieu}… Va donc lui dire bonjour, l\'air de rien.'],
  objDisguised: 'Entre en client par la porte d\'entrée. La cible est au fond.',
  objUndisguised: 'Entre comme tu veux… mais sans déguisement, on te reconnaîtra.',
  objArmed: 'C\'est fermé : coupe l\'<b>alarme</b> (boîtier près de la porte de service), puis entre par là.',
  objCut: 'Alarme coupée : entre par la <b>porte de service</b> (Tony peut l\'ouvrir).',
  objClock: '⏱ La cible s\'en va dans {t}',
};

/** Les répliques complètes d'une mission : les siennes, puis les génériques. */
export function missionLines(m: MissionDef): MissionLines {
  const out = { ...DEFAULT_LINES, ...m.lines } as MissionLines;
  const fill = (s: string) => s.replace(/\{lieu\}/g, m.place);
  for (const k of Object.keys(out) as (keyof MissionLines)[]) {
    const v = out[k];
    (out as unknown as Record<string, string | string[]>)[k] = Array.isArray(v) ? v.map(fill) : fill(v);
  }
  return out;
}
