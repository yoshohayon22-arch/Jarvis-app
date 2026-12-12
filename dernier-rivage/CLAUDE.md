# Dernier Rivage — règles du projet

Jeu de survie à la première personne sur une île tropicale, dans le navigateur.
Ce dossier (`dernier-rivage/`) est un projet autonome : il ne partage rien avec l'application Next.js à la racine du dépôt.

## Règles non négociables

- **Tout en français** : interface, pensées du personnage, messages de Bolt, journal, commentaires de code visibles par le joueur.
- **Aucune musique.** Uniquement des sons naturels, spatialisés en 3D.
- **Aucun HUD permanent.** Seules des alertes brèves apparaissent puis disparaissent. Tout le reste passe par la montre (qui met le jeu en pause) et par les pensées du personnage (qui servent aussi de tutoriel).
- **Assets CC0 uniquement** (Poly Haven, ambientCG). Chaque asset est noté dans `ASSETS.md` avec sa source et sa licence. Rien de protégé, jamais.
- **Secrets** : la clé ElevenLabs vit dans `.env`, jamais commitée. Rien de secret dans le code ni dans les logs.
- **Vérifier la documentation actuelle** de chaque librairie (Three.js, Rapier, Vite) avant de l'utiliser. Ne pas coder de mémoire.
- **Phase par phase.** À la fin de chaque phase, `npm run dev` lance un jeu jouable, suivi d'un résumé court : ce qui marche, ce qui reste.
- **Validation avant d'avancer** : architecture et plan de chaque phase, scripts audio du bunker, choix du félin (jaguar par défaut).
- **Cible : 60 FPS sur MacBook Neo.** La qualité s'ajuste seule (ombres, distance de vue, densité de végétation, post-traitement) à partir des FPS mesurés.

## Technique

- Three.js + Vite + **TypeScript** (strict). Physique : Rapier.
- Rendu : océan (vagues, reflets, écume), ciel physique, végétation instanciée avec vent, tonemapping ACES, bloom léger, brouillard atmosphérique.
- Contrôles : ZQSD + souris (AZERTY, via `KeyboardEvent.code`) et Gamepad API (PS/Xbox). Visée libre à la souris, aide à la visée à la manette.
- Sauvegarde : IndexedDB, 3 emplacements, automatique toutes les quelques minutes. Format versionné pour pouvoir migrer.
- L'île est **toujours la même**, façonnée à la main : heightmap + placements déterministes (graine fixe). Pas de génération aléatoire du monde.

## Organisation du code

```
src/
  core/      boucle de jeu, temps, événements, entrées, qualité auto, sauvegarde
  world/     terrain, biomes, océan, ciel, jour/nuit, lune, météo, végétation
  player/    déplacement, caméra, nage, interactions
  survival/  jauges, nourriture, eau, feu, santé
  robot/     Bolt (à partir de la phase 3)
  animals/   écosystème (à partir de la phase 4)
  ui/        montre, alertes, pensées, menus
  audio/     sons spatialisés, ambiances
```

- Les modules communiquent par un bus d'événements et un état de jeu central sérialisable ; pas d'imports croisés entre `survival/`, `robot/`, `animals/`.
- Toute valeur d'équilibrage (vitesse des jauges, durées, distances) vit dans des fichiers de configuration, pas en dur dans la logique.
- La logique de jeu (jauges, temps, météo) tourne à pas fixe et se teste sans rendu.

## Repères de conception

- Journée complète = 15 minutes réelles. Nuit plus ou moins sombre selon la phase de lune.
- Jauges : faim, soif, santé, fatigue. Elles baissent lentement ; la canicule accélère la soif.
- Le feu s'éteint sous la pluie s'il n'est pas abrité.
- Mort : réveil au camp, perte de ce qu'on portait.
- Bolt propose les plans et les objectifs ; il n'y a pas de liste de quêtes imposée.
- Le bunker est un refuge, jamais un danger.
- Le jeu est sans fin ; le mystère a une fin, puis la survie continue.

## Feuille de route

1. Île + survie de base (terrain, océan, ciel, jour/nuit, météo, végétation, déplacement, jauges, boire/manger, feu, montre, pensées, sons, sauvegarde, qualité auto)
2. Fabrication et camp
3. Bolt
4. Animaux et combat
5. Cyclones et volcan
6. Bunker et mystère (audios ElevenLabs)
7. Archipel
8. Finitions

Le document de conception complet fait foi en cas de doute ; ce fichier n'en est que le résumé.
