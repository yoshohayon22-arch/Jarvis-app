import * as THREE from 'three';
import type { Physics } from '../core/Physics';
import type { Input } from '../core/Input';
import type { AudioSystem } from '../core/Audio';
import type { HUD } from '../ui/HUD';
import type { Progress } from '../hideout/Progress';
import { money } from '../hideout/Progress';
import { hint, key, pad } from '../ui/Glyphs';
import { CasinoGames, type CasinoGame } from '../ui/CasinoGames';
import { CASINO, CASINO_LINES, CASINO_SPOTS, DRINK_PRICE, SLOTS } from '../data/casino';
import { CasinoInterior } from './CasinoInterior';

/**
 * Le casino Royal Flamingo (jalon 10) : la salle de jeu du Strip, et ce qu'on y fait.
 *
 *  - entrer : la porte est ouverte jour et nuit (annonce « Royal Flamingo ») ;
 *  - jouer : n'importe quelle machine à sous, ou la roulette (l'argent de Johnny, sauvegardé) ;
 *  - un verre au bar, un mot à la caissière, et la porte de la salle de comptage, gardée…
 *    pour le grand final.
 *
 * Pas de jeu avec la police aux trousses : le vigile refuse.
 */

export interface CasinoHost {
  scene: THREE.Scene;
  physics: Physics;
  input: Input;
  audio: AudioSystem;
  hud: HUD;
  progress: Progress;
  /** Étoiles de recherche actuelles. */
  wanted: () => number;
}

interface Action {
  label: string;
  run: () => void;
}

export class Casino {
  readonly interior: CasinoInterior;
  readonly games: CasinoGames;
  /** Une action du casino a pris le bouton « interagir » à cette image. */
  consumedInteract = false;
  private wasInside = false;
  private lastPrompt = '';
  private welcomed = false;

  constructor(private readonly host: CasinoHost) {
    this.interior = new CasinoInterior(host.scene, host.physics);
    this.games = new CasinoGames(host.hud.root, {
      money: () => host.progress.money,
      bet: (n) => host.progress.gamble(n),
      pay: (n) => host.progress.winnings(n),
      tick: (c) => host.audio.uiTick(c),
      reelStop: () => host.audio.dialClick(),
      win: (big) => (big ? host.audio.fanfare() : host.audio.uiTick(true)),
      close: (net) => {
        if (net !== 0) {
          host.hud.toast(net > 0 ? `🎰 Tu repars avec <b>+${money(net)}</b>. La chance te sourit !`
            : `🎰 La maison garde <b>${money(-net)}</b>. Ce sera pour la prochaine fois.`, 3500);
        }
        if (host.input.lastDevice === 'keyboard') host.input.requestPointerLock();
      },
    });
  }

  /** Johnny est dans la salle de jeu. */
  inside(p: THREE.Vector3): boolean {
    return p.x > CASINO.x0 && p.x < CASINO.x1 && p.z > CASINO.z0 && p.z < CASINO.z1 && p.y < 5;
  }

  /** Un jeu est ouvert : Johnny ne bouge plus. */
  get locksPlayer(): boolean {
    return this.games.isOpen;
  }

  /** Dernière invitation (pour les tests). */
  get prompt(): string {
    return this.lastPrompt;
  }

  /** Renvoie l'invitation à afficher. `canAct` = rien d'autre n'occupe Johnny. */
  update(dt: number, johnny: THREE.Vector3, driving: boolean, canAct: boolean): string {
    this.consumedInteract = false;
    const inside = !driving && this.inside(johnny);
    // On anime la salle quand Johnny est dans le quartier (on la voit à travers la vitre).
    const near = Math.abs(johnny.x - (CASINO.x0 + CASINO.x1) / 2) < 60 && Math.abs(johnny.z) < 60;
    this.interior.update(dt, near);
    if (inside && !this.wasInside) {
      this.host.hud.toast(`🦩 <b>${CASINO.name}</b> — casino`, 2400);
      if (!this.welcomed) {
        this.welcomed = true;
        this.host.hud.toast(CASINO_LINES.welcome, 4000);
      }
    }
    this.wasInside = inside;

    const it = inside && canAct ? this.action(johnny) : null;
    let prompt = '';
    if (it) {
      prompt = `${hint(key('E'), pad('square'))} ${it.label}`;
      if (this.host.input.pressed('interact')) {
        this.consumedInteract = true;
        it.run();
      }
    }
    this.lastPrompt = prompt;
    return prompt;
  }

  private action(p: THREE.Vector3): Action | null {
    const near = (s: { x: number; z: number; r: number }) => Math.hypot(p.x - s.x, p.z - s.z) < s.r;
    const hud = this.host.hud;
    // Machine à sous la plus proche, devant son tabouret.
    let best = -1;
    let bestD = 1.05;
    SLOTS.forEach((s, i) => {
      const d = Math.hypot(p.x - (s.x + Math.sin(s.rot) * 0.85), p.z - (s.z + Math.cos(s.rot) * 0.85));
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    if (best >= 0) return { label: 'Jouer à la <b>machine à sous</b>', run: () => this.play('slots') };
    if (near(CASINO_SPOTS.roulette)) return { label: 'Jouer à la <b>roulette</b>', run: () => this.play('roulette') };
    if (near(CASINO_SPOTS.cards)) return { label: 'S\'asseoir à la <b>table de cartes</b>', run: () => this.say(CASINO_LINES.cards) };
    if (near(CASINO_SPOTS.privateDoor)) return { label: 'Ouvrir la porte <b>« Privé »</b>', run: () => this.say(CASINO_LINES.privateDoor) };
    if (near(CASINO_SPOTS.cage)) {
      return { label: 'Parler à la <b>caissière</b>', run: () => this.say(`${CASINO_LINES.cage} (Tu as ${money(this.host.progress.money)}.)`) };
    }
    if (near(CASINO_SPOTS.bar)) {
      return {
        label: `Commander un <b>cocktail</b> (${money(DRINK_PRICE)})`,
        run: () => {
          if (!this.host.progress.gamble(DRINK_PRICE)) {
            this.say('Le barman : « Revenez quand vous aurez de quoi payer. »');
            return;
          }
          this.host.audio.uiTick(true);
          hud.toast(`🍹 ${CASINO_LINES.drink}`, 3000);
        },
      };
    }
    return null;
  }

  private say(text: string): void {
    this.host.audio.uiTick(false);
    this.host.hud.toast(text, 3800);
  }

  private play(game: CasinoGame): void {
    if (this.host.wanted() > 0) {
      this.say(CASINO_LINES.wanted);
      return;
    }
    if (this.host.progress.money < 10) {
      this.say(CASINO_LINES.broke);
      return;
    }
    this.host.audio.uiTick(true);
    this.host.input.releasePointerLock();
    this.games.open(game);
  }
}
