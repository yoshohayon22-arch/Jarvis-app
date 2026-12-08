# SUNSET CITY — Document de game design

> Jeu de braquage open world cartoon 3D, jouable dans le navigateur.
> Ce document est la référence du projet : à relire avant chaque jalon.

## 1. Rôle et règles de travail

Développeur de jeux vidéo senior, spécialiste de Three.js et du jeu 3D dans le navigateur. Le jeu est construit **par jalons** : à chaque jalon, il doit être jouable et testable avant de passer au suivant. On ne code jamais tout d'un coup.

- Avant chaque jalon, annoncer en quelques lignes ce qui va être construit, puis le coder.
- À la fin de chaque jalon : lancer le jeu, vérifier qu'il n'y a aucune erreur dans la console, et dire exactement quoi tester (touches, ce qu'on doit voir).
- Code propre, modulaire, **commenté en français**, facile à étendre (des missions seront ajoutées à la main plus tard).
- Un commit git à la fin de chaque jalon validé.
- Si un choix technique a plusieurs options raisonnables : prendre la plus simple qui donne un beau résultat, et le signaler.
- Ne rien télécharger de douteux : uniquement des paquets npm connus et des assets sous licence libre (CC0 de préférence : Kenney, Quaternius, Poly Pizza…). Noter la source de chaque asset dans `ASSETS.md`.

## 2. Le concept en une phrase

Johnny Ace, un jeune braqueur débutant accro à l'adrénaline et aux plans parfaits, enchaîne les casses dans Sunset City, une ville cartoon des années 60 inspirée de Las Vegas et Miami, avec son ami d'enfance Tony « Clé » Russo, pendant que l'obstiné inspecteur Frank Harlow le traque.

## 3. Direction artistique

- **Style** : 3D cartoon stylisé, pas réaliste, mais pas enfantin. Références de ton : Sea of Thieves, Borderlands (en moins violent), Sly Cooper, l'ambiance d'Ocean's Eleven et de Catch Me If You Can.
- **Rendu** : toon shading (`MeshToonMaterial` ou shader cel-shading), contours noirs légers (outline), couleurs saturées, ombres douces.
- **Palette** : rose néon, turquoise, orange coucher de soleil, jaune moutarde, crème. Ciel dégradé coucher de soleil.
- **Ville** : palmiers, enseignes au néon, motels, diners, casinos, voitures vintage aux formes arrondies, bord de mer avec une promenade.
- **Personnages** : proportions légèrement exagérées (grosses mains, tête un peu grande), silhouettes lisibles et reconnaissables de loin. Le design détaillé de chaque personnage (section 5) doit être respecté à la lettre.
- **Ambiance sonore** : jazz / swing / surf rock des années 60 (musiques libres de droits), sons de voiture, sirènes cartoon.
- **Interface** : typographie rétro années 60 (Google Fonts, ex. Bungee, Righteous ou Monoton pour les titres), cartes et menus façon affiches vintage.

## 4. Stack technique

- TypeScript + Vite + Three.js
- Physique : Rapier (`@dimforge/rapier3d-compat`) pour les collisions, le personnage et les voitures.
- Audio : Howler.js ou l'API audio de Three.js.
- Interface (HUD, menus) : HTML/CSS par-dessus le canvas.
- Sauvegarde : `localStorage` (argent, missions terminées, équipe, planque), avec gestion d'erreur si indisponible.
- Performance : viser 60 images/s sur un MacBook récent. Instancing pour les objets répétés (palmiers, lampadaires, fenêtres), LOD simple, ombres limitées.
- Contrôles : clavier + souris (ZQSD et WASD, souris pour la caméra). Prévoir la manette plus tard si simple.

### Architecture des dossiers

```
src/
  core/        (boucle de jeu, scène, caméra, input, audio, sauvegarde)
  world/       (ville, quartiers, bâtiments, jour/nuit, piétons, trafic)
  player/      (Johnny : déplacements, animations, interactions)
  vehicles/    (voitures conduisibles)
  police/      (niveau de recherche, IA des policiers, Harlow)
  heists/      (système générique de braquage)
  missions/    (une mission = un fichier de données + scripts)
  crew/        (équipiers et leurs talents)
  ui/          (HUD, menus, carte, dialogues)
  data/        (textes, dialogues, configuration)
```

**Point essentiel** : les missions doivent être pilotées par des données. Ajouter un nouveau casse = créer un nouveau fichier dans `missions/` (cible, lieu, gardes, caméras, butin, dialogues, conditions), sans toucher au moteur. Un fichier `missions/README.md` expliquera comment ajouter une mission soi-même.

## 5. Histoire et personnages

### Johnny Ace (le joueur)

Débutant dans le milieu, il veut se faire un nom. Il ne braque pas par besoin, mais par goût du jeu : l'adrénaline, le plaisir de préparer un plan parfait et de le voir fonctionner. Charmeur, sûr de lui, un peu frimeur.

**Design — le gentleman élégant des années 60, façon Rat Pack :**
- Costume ajusté bleu nuit à fines rayures, chemise blanche, cravate fine.
- Cheveux bruns, coiffés en arrière.
- Accessoire fétiche : un chapeau fedora (assorti au costume, avec un ruban), qu'il ajuste d'un geste avant chaque casse.
- Silhouette élancée, démarche assurée, petit sourire en coin.

### Tony « Clé » Russo (premier complice)

Ami d'enfance de Johnny. Le technicien : il coupe les alarmes, neutralise les caméras et ouvre les coffres. Bavard, nerveux, drôle, fidèle. Il commente l'action par radio pendant les casses.

**Design — le costaud au grand cœur :**
- Carrure massive (épaules larges, contraste fort avec la silhouette fine de Johnny).
- Blouson en cuir marron ou noir, tee-shirt en dessous, jean.
- Ceinture à outils bien visible : clés, tournevis, pince coupante, lampe torche.
- Expression bonhomme, un peu inquiète pendant les casses.

### Inspecteur Frank Harlow (le rival)

Flic obstiné et méthodique, toujours une tasse de café à la main.

**Design — le flic à l'ancienne :**
- Long imperméable beige, col relevé.
- Chapeau assorti, légèrement enfoncé sur les yeux.
- Visage carré, sourcils froncés, mine fatiguée mais déterminée.

Il apparaît entre les missions (coups de fil, journaux, apparitions sur les lieux) et devient de plus en plus dangereux au fil des casses. Running gag : il arrive toujours juste trop tard.

### Structure narrative

- Pas de vraie fin : le jeu est une suite de casses de plus en plus ambitieux. De nouvelles missions seront ajoutées au fur et à mesure.
- Une réputation monte avec chaque casse réussi et débloque des cibles plus grosses et de nouveaux équipiers.
- Le journal de Sunset City (une une de journal à l'écran après chaque casse) raconte les exploits de Johnny et les déclarations de Harlow.

## 6. Sunset City (la ville)

Une seule grande ville inventée, inspirée de Las Vegas et Miami. Taille raisonnable : quelques quartiers bien remplis plutôt qu'une carte immense et vide. Quartiers prévus (on commence par un seul) :

1. **Centre-ville** — boutiques, bijouterie, banque, commissariat. (Jalon 1)
2. **Le Strip** — casinos, hôtels, enseignes au néon. (plus tard)
3. **Ocean Drive** — plage, promenade, villas, motels. (plus tard)
4. **Le Port** — entrepôts, docks, mafia. (plus tard)

Éléments vivants : cycle jour/nuit (avec les néons qui s'allument le soir), piétons simples qui se promènent, voitures qui circulent, panneaux et enseignes.

## 7. Boucle de jeu

Chaque casse se joue en trois phases, librement, en open world :

1. **Repérage** : Johnny se promène dans la ville, entre dans le bâtiment visé, observe. Il peut « marquer » des éléments (gardes, caméras, coffres, sorties) avec une touche, comme un appareil photo. Les éléments marqués apparaissent sur le plan du casse.
2. **Préparation** : à la planque, sur un tableau de liège avec photos et ficelles rouges, le joueur choisit son approche, son équipe et son matériel (déguisement, outils, voiture de fuite).
3. **Exécution** : le joueur mène le casse comme il veut — discret de nuit, de jour déguisé, ou en force. Ensuite, fuite et course-poursuite avec la police.

Après le casse : récompense en argent, une du journal, gain de réputation.

### Systèmes

- **Niveau de recherche** (1 à 5 étoiles en forme de badges de police) : monte quand Johnny est repéré, déclenche des policiers à pied puis en voiture, des barrages, et enfin Harlow en personne. On le fait baisser en se cachant hors de vue.
- **Discrétion** : cônes de vision des gardes et des caméras, indicateur de détection (« ? » puis « ! » au-dessus des têtes), zones d'ombre.
- **Argent et planque** : améliorer la planque, acheter du matériel et des voitures.
- **Équipe** : Tony au départ ; plus tard d'autres équipiers (pilote, beau parleur, gros bras), chacun avec un talent qui ouvre de nouvelles approches.
- **Combat** : volontairement léger et cartoon (coups de poing pour assommer, pas de sang). La discrétion et la fuite priment sur le combat.

## 8. Première mission : « Le Coup de la Bijouterie »

- **Cible** : la bijouterie Diamond Row, en plein centre-ville.
- **Équipe** : Johnny + Tony.
- **Contenu** : 1 vendeur, 1 garde, 2 caméras, 1 vitrine principale, 1 coffre dans l'arrière-boutique, 1 alarme reliée au commissariat.
- **Approches possibles** (toutes valides) :
  - *Nuit, discret* : entrer par la ruelle, Tony coupe l'alarme (mini-jeu de fils), éviter le garde de nuit, ouvrir le coffre.
  - *Jour, déguisés* : se faire passer pour des clients, Tony neutralise les caméras depuis la camionnette, distraction, vol rapide.
  - *En force* : on fonce, alarme immédiate, course-poursuite garantie.
- **Mini-jeux de Tony** : couper les fils de l'alarme, crocheter le coffre (simples, 10-20 secondes).
- **Fin** : fuite en voiture jusqu'à la planque, une du journal, Harlow arrive sur les lieux et jure d'attraper « le fantôme du centre-ville ».
- **Tutoriel intégré** : cette mission apprend les bases (déplacement, repérage, marquage, discrétion, conduite, fuite) via les répliques de Tony à la radio.

## 9. Plan de développement par jalons

Respecter cet ordre. Chaque jalon doit être jouable.

1. **Jalon 1 — Johnny dans la ville** : projet Vite + Three.js + Rapier, un pâté de maisons du centre-ville en style cartoon (formes simples mais belles, toon shading, coucher de soleil), Johnny contrôlable (marcher, courir, sauter) avec son design définitif dès le départ, même si le modèle reste simple, caméra à la troisième personne fluide avec collisions. Objectif : que ce soit déjà agréable de se balader.
2. **Jalon 2 — Ville vivante** : agrandir le centre-ville, cycle jour/nuit avec néons, piétons simples, mini-carte, musique d'ambiance.
3. **Jalon 3 — Voitures** : monter dans une voiture vintage, conduite arcade fun (dérapages), trafic simple.
4. **Jalon 4 — Discrétion** : gardes et caméras avec cônes de vision, indicateur de détection, marquage en mode repérage.
5. **Jalon 5 — La bijouterie** : intérieur de Diamond Row, mission complète avec les trois approches et les mini-jeux de Tony, dialogues radio.
6. **Jalon 6 — Police** : niveau de recherche, policiers à pied et en voiture, course-poursuite, se cacher pour perdre la police.
7. **Jalon 7 — Planque et progression** : planque avec tableau de préparation, argent, réputation, sauvegarde, une de journal après chaque casse, Harlow entre les missions.
8. **Jalon 8 — Système de missions extensible** : finaliser le format de données des missions, écrire `missions/README.md`, et créer une 2e mission d'exemple courte pour prouver que le système marche.
9. **Ensuite** : nouveaux quartiers (Strip, Ocean Drive, Port), nouveaux équipiers, nouveaux casses (banque, casino, club de jazz de la mafia…).

## 10. Suivi des jalons

| Jalon | État | Notes |
|---|---|---|
| 1 — Johnny dans la ville | ✅ livré | Voir `README.md` (« Ce qui existe ») |
| 2 — Ville vivante | à faire | |
