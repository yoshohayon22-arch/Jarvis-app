import { HUD } from './ui/HUD';
import { Physics } from './core/Physics';
import { Game } from './core/Game';

/**
 * Point d'entrée : charge les polices (pour les enseignes), le moteur physique,
 * construit la ville puis affiche l'affiche-titre.
 */
async function boot(): Promise<void> {
  const hud = new HUD(document.getElementById('ui')!);
  try {
    hud.setLoadingText('Impression des enseignes…');
    await Promise.all([
      document.fonts.load('64px Bungee'),
      document.fonts.load('20px Righteous'),
    ]);

    hud.setLoadingText('Réglage de la physique…');
    const physics = await Physics.create();

    hud.setLoadingText('Construction de Sunset City…');
    // On laisse le navigateur afficher le message avant le gros travail de construction.
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    const game = new Game(document.getElementById('game')!, physics, hud);
    game.renderOnce();
    if (import.meta.env.DEV) (window as unknown as { __game: Game }).__game = game;

    // Sur l'affiche-titre on peut déjà utiliser la manette (✕ pour jouer).
    await hud.showTitle(game.input);
    // Premier lancement : choix du style des personnages (sauvegardé pour la suite).
    await game.firstStyleChoice();
    if (game.input.lastDevice === 'keyboard') game.input.requestPointerLock();
    game.start();
  } catch (err) {
    console.error(err);
    hud.showError('Oups, la ville n\'a pas pu se charger. Vérifiez que WebGL est activé.');
  }
}

boot();
