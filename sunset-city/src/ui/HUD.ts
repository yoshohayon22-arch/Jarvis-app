import '@fontsource/bungee';
import '@fontsource/righteous';
import './hud.css';

/**
 * Interface HTML superposée au jeu : écran de chargement, affiche-titre,
 * logo, aide des commandes et compteur d'images par seconde.
 */
export class HUD {
  private root: HTMLElement;
  private loading: HTMLElement;
  private title: HTMLElement;
  private help: HTMLElement;
  private fps: HTMLElement;
  private fpsVisible = false;
  private frames = 0;
  private fpsTimer = 0;

  constructor(container: HTMLElement) {
    this.root = container;
    this.root.innerHTML = `
      <div class="loading" id="loading">
        <div class="loading-title">SUNSET CITY</div>
        <div class="loading-sub" id="loading-text">Chargement de la ville…</div>
      </div>
      <div class="title-card hidden" id="title-card">
        <div class="poster">
          <div class="poster-top">Sunset City présente</div>
          <h1>JOHNNY ACE</h1>
          <div class="poster-tag">Le braquage, c'est un art.</div>
          <button class="play" id="play">Cliquer pour jouer</button>
          <div class="poster-note">Jalon 1 · Balade au centre-ville</div>
        </div>
      </div>
      <div class="hud hidden" id="hud">
        <div class="logo">SUNSET<span>CITY</span></div>
        <div class="help" id="help">
          <div><b>ZQSD / WASD</b> se déplacer</div>
          <div><b>Maj</b> courir · <b>Espace</b> sauter</div>
          <div><b>Souris</b> caméra · <b>Molette</b> zoom</div>
          <div><b>T</b> ajuster le chapeau · <b>H</b> masquer l'aide</div>
          <div><b>Échap</b> libérer la souris · <b>F3</b> i/s</div>
        </div>
        <div class="fps hidden" id="fps"></div>
        <div class="crosshint hidden" id="lockhint">Cliquer pour reprendre le contrôle de la caméra</div>
      </div>
    `;
    this.loading = this.root.querySelector('#loading')!;
    this.title = this.root.querySelector('#title-card')!;
    this.help = this.root.querySelector('#help')!;
    this.fps = this.root.querySelector('#fps')!;
  }

  setLoadingText(text: string): void {
    this.root.querySelector('#loading-text')!.textContent = text;
  }

  showError(message: string): void {
    this.setLoadingText(message);
    this.loading.classList.add('error');
  }

  /** Affiche l'affiche-titre et attend le clic du joueur. */
  showTitle(): Promise<void> {
    this.loading.classList.add('hidden');
    this.title.classList.remove('hidden');
    return new Promise((resolve) => {
      this.root.querySelector('#play')!.addEventListener('click', () => {
        this.title.classList.add('hidden');
        this.root.querySelector('#hud')!.classList.remove('hidden');
        resolve();
      }, { once: true });
    });
  }

  toggleHelp(): void {
    this.help.classList.toggle('hidden');
  }

  toggleFps(): void {
    this.fpsVisible = !this.fpsVisible;
    this.fps.classList.toggle('hidden', !this.fpsVisible);
  }

  setPointerLocked(locked: boolean): void {
    this.root.querySelector('#lockhint')!.classList.toggle('hidden', locked);
  }

  update(dt: number, info: () => string): void {
    this.frames++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 0.5) {
      if (this.fpsVisible) this.fps.textContent = `${Math.round(this.frames / this.fpsTimer)} i/s · ${info()}`;
      this.frames = 0;
      this.fpsTimer = 0;
    }
  }
}
