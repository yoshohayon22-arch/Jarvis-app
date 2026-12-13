// Point d'entrée : initialise la physique (WebAssembly) puis lance le jeu.

import './style.css';
import { initRapier } from './core/Physics';
import { Game } from './core/Game';

async function boot(): Promise<void> {
  await initRapier();
  const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
  const ui = document.querySelector<HTMLElement>('#ui')!;
  const game = new Game(canvas, ui);
  game.start();
}

boot().catch((e) => {
  console.error(e);
  document.body.insertAdjacentHTML('beforeend', `<pre class="fatal">Impossible de démarrer : ${String(e)}</pre>`);
});
