import type { Input } from '../core/Input';
import { hint, key, pad } from './Glyphs';
import { dollars } from './HeistHUD';

/**
 * La une du journal qui tournoie à l'écran à la fin d'un coup (jalon 5), façon film noir.
 * Le titre dépend de la manière : discrète, déguisée ou en force ; il change quand on rejoue
 * le coup (jalon 7), et la citation de Harlow suit son soupçon.
 */

export type Approach = 'discret' | 'deguise' | 'force';

export interface FrontPage {
  approach: Approach;
  /** Butin total, en dollars. */
  loot: number;
  /** Heure du coup (« 3 h 12 »). */
  time: string;
  /** Combien de fois ce coup a été réussi (1 = la première). */
  count?: number;
  /** Jour de jeu (date du journal). */
  day?: number;
  /** Soupçon de Harlow (0 à 100) : sa citation change. */
  suspicion?: number;
}

/** Titre de la une (pour les coupures de presse du tableau des plans). */
export function headline(approach: Approach, count = 1): string {
  return count > 1 ? REPEAT[approach].title : HEADLINES[approach].title;
}

/** Quand le même coup est rejoué : la presse s'agace. */
const REPEAT: Record<Approach, { title: string; sub: string }> = {
  discret: { title: 'LE FANTÔME A ENCORE FRAPPÉ', sub: 'Diamond Row dévalisée pour la {n}e fois… toujours sans une trace' },
  deguise: { title: 'LE MOUSTACHU EST REVENU !', sub: 'Pour la {n}e fois, un « client charmant » vide la joaillerie' },
  force: { title: 'DIAMOND ROW ENCORE PILLÉE', sub: '{n}e attaque : les assureurs ne répondent plus au téléphone' },
};

/** La citation de Harlow, selon ce qu'il soupçonne. */
const QUOTES = [
  'Un jour, je l\'attraperai. Le fantôme du centre-ville.',
  'Je connais ses habitudes, maintenant. Il aime le jazz, ce voyou.',
  'Je sais où il boit son café. Ses jours sont comptés.',
];

const MONTHS = ['août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

/** Date du journal : le jour 1 est le mardi 14 août 1962. */
function dateOf(day: number): string {
  const d = new Date(1962, 7, 14 + (day - 1));
  return `${DAYS[(d.getDay() + 6) % 7]} ${d.getDate()} ${MONTHS[d.getMonth() - 7] ?? 'août'} 1962`;
}

const HEADLINES: Record<Approach, { title: string; sub: string; body: string }> = {
  discret: {
    title: 'LE FANTÔME DE DIAMOND ROW',
    sub: 'Le Cœur de Sunset s\'est volatilisé… sans une seule trace',
    body: 'Ni effraction visible, ni témoin, ni alarme : au petit matin, le coffre de la célèbre joaillerie '
      + 'était vide. « Les fils de l\'alarme ont été coupés comme par un chirurgien », confie un policier.',
  },
  deguise: {
    title: 'VOLÉ EN PLEIN JOUR !',
    sub: 'Un « client moustachu » repart avec le Cœur de Sunset',
    body: 'Le vendeur, M. Mortimer, se souvient d\'un homme très poli, à lunettes et moustache. '
      + '« Il a demandé le prix d\'une bague, puis il a disparu. Le coffre aussi, apparemment. »',
  },
  force: {
    title: 'COUP DE FORCE À DIAMOND ROW',
    sub: 'Alarmes hurlantes, police sur les dents : le voleur s\'est envolé',
    body: 'Sirènes, gardes en alerte et voitures de patrouille n\'y ont rien fait : le cambrioleur a filé '
      + 'avant le bouclage du quartier. Le Cœur de Sunset reste introuvable.',
  },
};

export class Newspaper {
  private readonly wrap: HTMLElement;
  private resolve: (() => void) | null = null;
  private openTime = 0;

  constructor(root: HTMLElement) {
    this.wrap = document.createElement('div');
    this.wrap.className = 'newspaper-wrap hidden';
    root.appendChild(this.wrap);
    this.wrap.addEventListener('click', () => this.close());
  }

  get isOpen(): boolean {
    return this.resolve !== null;
  }

  /** Affiche la une ; la promesse se résout quand le joueur la ferme. */
  show(page: FrontPage): Promise<void> {
    const count = page.count ?? 1;
    const base = HEADLINES[page.approach];
    const rep = REPEAT[page.approach];
    const h = count > 1 ? { ...base, title: rep.title, sub: rep.sub.replace('{n}', String(count)) } : base;
    const sus = page.suspicion ?? 0;
    const quote = QUOTES[sus >= 60 ? 2 : sus >= 30 ? 1 : 0];
    this.wrap.innerHTML = `
      <div class="newspaper">
        <div class="np-mast">
          <div class="np-name">LA GAZETTE DE SUNSET CITY</div>
          <div class="np-meta"><span>Édition spéciale</span><span>${dateOf(page.day ?? 1)}</span><span>10 cents</span></div>
        </div>
        <div class="np-headline">${h.title}</div>
        <div class="np-sub">${h.sub}</div>
        <div class="np-body">
          <div>
            <div class="np-photo">${PHOTO}</div>
            <div class="np-caption">Le seul « portrait » du suspect, par un témoin. Ressemblance non garantie.</div>
          </div>
          <div class="np-text">
            <p>${h.body}</p>
            <p>Le préjudice est estimé à <span class="np-loot">${dollars(page.loot)}</span>. Les faits remontent à ${page.time}.</p>
            <div class="np-quote">« ${quote} »<br>— Inspecteur Frank Harlow, 1<sup>er</sup> district</div>
          </div>
        </div>
        <div class="np-continue">${hint(key('Entrée') + ' ou clic', pad('cross'))} Continuer</div>
      </div>`;
    this.wrap.classList.remove('hidden');
    this.openTime = performance.now();
    return new Promise((res) => {
      this.resolve = res;
    });
  }

  /** La manette ne déclenche pas d'événements : on l'interroge à chaque image. */
  update(input: Input): void {
    if (!this.resolve) return;
    // On laisse la une finir de tourner avant d'accepter de la fermer.
    if (performance.now() - this.openTime < 1200) return;
    if (input.pressed('menuConfirm') || input.pressed('interact') || input.pressed('jump')) this.close();
  }

  private close(): void {
    if (!this.resolve || performance.now() - this.openTime < 1200) return;
    this.wrap.classList.add('hidden');
    const r = this.resolve;
    this.resolve = null;
    r();
  }
}

/** Croquis du suspect : un chapeau mou et un point d'interrogation. */
const PHOTO = `<svg viewBox="0 0 180 170">
  <rect width="180" height="170" fill="#d9cfb8"/>
  <ellipse cx="90" cy="150" rx="70" ry="30" fill="#3a332c"/>
  <ellipse cx="90" cy="95" rx="34" ry="40" fill="#bfb39a" stroke="#1e1a16" stroke-width="3"/>
  <ellipse cx="90" cy="64" rx="62" ry="12" fill="#1e1a16"/>
  <path d="M52 64 Q56 22 90 22 Q124 22 128 64 Z" fill="#1e1a16"/>
  <rect x="54" y="52" width="72" height="8" fill="#7a6a58"/>
  <text x="90" y="118" font-size="54" text-anchor="middle" fill="#1e1a16" font-family="Bungee, sans-serif">?</text>
</svg>`;
