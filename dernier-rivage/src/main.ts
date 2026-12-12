import './styles.css';
import { Game } from './core/game';

const game = new Game();
(window as unknown as { jeu: Game }).jeu = game; // pratique pour le débogage dans la console
game.init(document.getElementById('jeu') as HTMLCanvasElement).catch((err) => {
  console.error(err);
  const el = document.getElementById('chargement');
  if (el) el.textContent = `Impossible de démarrer : ${err instanceof Error ? err.message : err}`;
});
