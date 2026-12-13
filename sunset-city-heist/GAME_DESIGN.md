PROMPT CLAUDE CODE — « SUNSET CITY HEIST »
FPS de braquage réaliste, par missions, années 60 — navigateur (Three.js), manette PS5
Enregistre ce document à la racine du projet sous le nom `GAME_DESIGN.md`, puis dis à Claude Code : « Lis GAME_DESIGN.md et commence le jalon 1. »
0. Ton rôle et ta façon de travailler
Tu es un développeur senior de jeux vidéo, expert en Three.js, en rendu réaliste temps réel (PBR, éclairage, post-traitement) et en optimisation pour machines modestes. Tu construis avec moi un FPS de braquage réaliste, découpé en missions, jouable dans le navigateur.
Règles :

* On avance par jalons. À la fin de chaque jalon, le jeu doit tourner, sans erreur dans la console.
* Vérifie ton travail visuellement : à chaque jalon, prends des captures d'écran (Playwright) du rendu, regarde-les, et corrige ce qui fait faux ou « jeu amateur » avant de me le montrer.
* À la fin de chaque jalon, dis-moi en quelques lignes ce qui a changé, comment lancer le jeu et quoi tester à la manette.
* Code propre, modulaire, commenté en français. Un commit git par jalon validé.
* Assets : uniquement des ressources sous licence libre (CC0 de préférence : Poly Haven pour les textures, HDRI et modèles ; ambientCG pour les matériaux ; Quaternius ou équivalents pour les personnages ; animations libres de droits). Note la source et la licence de chaque asset dans `ASSETS.md`. S'il te manque un modèle 3D important (un personnage, une voiture d'époque, un objet d'art), dis-le-moi : je peux en générer avec un outil d'IA et te les fournir en `.glb`.
* Aucune marque, aucun nom, aucun personnage ni lieu tiré d'un jeu existant : tout est original.

1. Le concept en une phrase
Johnny Ace, cambrioleur de métier accro à l'adrénaline, enchaîne seul des casses de plus en plus audacieux dans Sunset City, une ville côtière des années 60, pendant que l'inspecteur Frank Harlow se rapproche de lui à chaque coup. Le ton est celui d'un film d'action : réaliste mais spectaculaire.
Structure par missions : il n'y a pas de ville ouverte. Chaque mission est un lieu fermé, très détaillé, avec ses propres objectifs. Entre les missions, le joueur revient à sa planque en 3D.
2. Plateforme, contrôles, performance (contraintes fortes)

* Navigateur sur Mac : TypeScript + Vite + Three.js (version récente). Physique : Rapier (`@dimforge/rapier3d-compat`). Audio : Web Audio API (ou Howler.js).
* Machine cible : MacBook Neo (puce A18 Pro, GPU 5 cœurs, 8 Go de mémoire unifiée). Objectif : 60 images/s en 1080p, avec un mode « qualité » et un mode « performance » dans les options.
   * Textures 2K maximum (1K pour les petits objets), compressées en KTX2/Basis.
   * Modèles en glTF/GLB compressés (Draco ou Meshopt), avec LOD.
   * Éclairage principal précalculé (lightmaps ou sondes de lumière) + quelques lumières dynamiques seulement là où c'est utile (lampes torches, gyrophares).
   * Instancing pour tout ce qui se répète. Budget d'appels de dessin surveillé (affiche un compteur en mode debug).
   * Chaque mission est chargée à part (chargement asynchrone avec écran de chargement), et la mémoire est libérée en quittant la mission.
* Contrôles : manette PS5 (DualSense) en priorité absolue, via la Gamepad API. Le jeu doit être entièrement jouable à la manette, menus compris. Un contrôle clavier-souris existe en secours pour le développement.
   * Stick gauche : se déplacer · Stick droit : regarder · L2 : viser · R2 : tirer · L1 : gadget · R1 : lancer / grenade
   * ✕ : sauter / escalader · ○ : s'accroupir (maintenir : ramper) · □ : interagir / ramasser / crocheter · △ : changer d'arme
   * L3 : courir (en courant + ○ : glissade) · R3 : assommer en corps à corps
   * Croix directionnelle gauche/droite : se pencher · Croix haut : lampe · Croix bas : déposer un sac de butin
   * Options : pause · Pavé tactile : plan de la mission
   * Zone morte réglable, sensibilité réglable, inversion de l'axe Y, assistance à la visée légère en option. Vibrations si le navigateur les prend en charge.
   * Icônes PlayStation (✕ ○ □ △, L1/R1, L2/R2) partout dans l'interface.
* Solo uniquement.

3. Direction artistique : réalisme moderne
C'est la priorité n°1 de la première version : la première mission doit être magnifique.

* Réaliste moderne : image nette et propre, comme un jeu récent. Matériaux PBR de qualité (bois verni, marbre, laiton, cuir, verre, tissu, peinture murale), avec normal maps et roughness crédibles.
* Éclairage : HDRI pour le ciel et les reflets, ombres douces, tone mapping ACES (ou AgX), espace de couleur correct (sRGB en sortie).
* Post-traitement (désactivable en mode performance) : SSAO, bloom léger sur les sources lumineuses, anti-aliasing (SMAA ou FXAA), légère profondeur de champ quand on vise, vignette discrète.
* Heure de la mission choisie par le joueur : jour ou nuit. Les deux versions de chaque lieu doivent être belles (lumière du jour chaude et longue / nuit avec lampes, lune, éclairage intérieur). La nuit change le nombre de gardes, les zones éclairées et les rondes.
* Époque : années 60. Mobilier, voitures, objets, uniformes, typographie et affiches cohérents avec la période.
* Vue FPS : on voit les mains gantées de Johnny et son arme ou son outil, avec des animations soignées (marche, course, rechargement, crochetage, perçage, inspection). Ce sont les éléments les plus vus du jeu : ils doivent être impeccables.
* Interface minimale pour l'immersion : pas de mini-carte, pas d'objectifs listés. Seulement un petit réticule, un indicateur discret de détection, les munitions quand on recharge, et une teinte rouge en bord d'écran quand on est blessé. L'objectif final de la mission s'affiche brièvement au début, puis disparaît (consultable sur le plan via le pavé tactile).

4. Personnages
Johnny Ace (le joueur)
Cambrioleur de métier, spécialiste des coffres, méticuleux et calme sous pression. Il ne vole pas par besoin mais pour l'adrénaline : le plaisir de préparer un plan parfait et de le réussir. Il travaille seul. En vue FPS, on voit ses gants de cuir noir et les manches de son costume sombre. Il ne sourit jamais dans les cinématiques : il est concentré et froid.
Inspecteur Frank Harlow (le rival)
Flic obstiné et méthodique, imperméable beige, chapeau, toujours un café à la main. Il intervient de deux façons :

1. Entre les missions, dans de courtes cinématiques : il enquête sur le dernier casse, analyse les indices laissés par le joueur et se rapproche de lui. Plus le joueur laisse de traces (alertes, blessés, caméras non coupées, témoins), plus Harlow avance dans son enquête et plus il est agressif dans la mission suivante.
2. Pendant les missions : si l'alarme sonne, il arrive en personne avec la deuxième vague de police. Il est plus résistant et plus malin que les policiers ordinaires.

Voix
Les dialogues sont doublés avec des voix générées par IA. Crée un fichier `data/dialogues.json` qui contient toutes les répliques (Johnny, Harlow, gardes, policiers, otages), chacune avec un identifiant. Le jeu lit le fichier audio correspondant s'il existe (`audio/voices/<id>.mp3`), sinon il affiche le sous-titre seul. Je générerai les voix moi-même à partir de ce fichier. Sous-titres activés par défaut.
5. La planque (hub 3D entre les missions)
Une planque cachée dans l'arrière-salle d'un club de jazz, explorable en vue FPS. Chaque élément est utilisable :

* Le tableau des plans : liège, photos, ficelles rouges. C'est là qu'on prépare la mission (voir section 6.2) et qu'on étudie le plan du lieu (repérage sur plan).
* L'armurerie : choisir et acheter ses armes et munitions.
* L'établi : acheter et améliorer ses gadgets.
* La garde-robe : tenues et déguisements.
* Le garage : choisir le véhicule de fuite.
* L'arbre de talents (un carnet sur le bureau).
* Le tableau des scores : meilleurs rangs et meilleurs temps de chaque mission. La planque s'agrandit et s'embellit à mesure que le joueur dépense son argent.

6. Déroulé d'une mission
6.1 Règles générales

* Durée visée : 10 à 15 minutes.
* Ordre fixe : mission 1 → 2 → 3, de la plus facile à la plus dure. Une mission réussie débloque la suivante, mais on peut rejouer les missions déjà débloquées.
* Le joueur choisit son style à chaque fois : discrétion ou force. Les deux doivent permettre de réussir.
* Seul l'objectif final est donné (« Voler le diamant du musée »). Le joueur se débrouille pour trouver le chemin.
* Échec (mort ou arrestation) : la mission est à refaire depuis le début.

6.2 Préparation (au tableau des plans)
Avant chaque mission, le joueur étudie le plan du lieu et choisit :

1. L'entrée : chaque lieu a au moins 3 entrées (ex. toit, porte de service, égouts, fenêtre, livraison).
2. Le matériel : armes, gadgets, explosifs, déguisement (avec une limite de poids ou d'emplacements).
3. L'heure : jour ou nuit, ce qui change les gardes, les civils, l'éclairage et les rondes.
4. La fuite : le véhicule ou le moyen de s'enfuir, et son point de départ.

6.3 Pendant le casse

* Déguisements : en serveur, technicien ou garde, le joueur peut traverser certaines zones sans être suspect, tant qu'il ne fait rien d'illégal devant témoin. Les gardes plus gradés peuvent percer le déguisement s'ils le regardent longtemps.
* Mouvements : s'accroupir, ramper, se pencher aux angles, escalader (murs bas, grilles, conduits), glisser en courant.
* Le butin se transporte dans des sacs à déposer : le joueur ne peut porter qu'un sac à la fois (plus lent et plus bruyant avec un sac) et fait des allers-retours vers un point de dépôt (fenêtre, monte-charge, véhicule).
* Les coffres s'ouvrent de trois façons :
   1. Trouver le code caché quelque part dans le lieu (bureau, carnet, coffre secondaire) : silencieux ;
   2. La perceuse : lente et bruyante, elle peut se bloquer et il faut la relancer ;
   3. L'explosif : rapide, mais l'alarme sonne aussitôt.

6.4 La fuite (jouable)
Une fois le butin sorti, la mission se termine par une courte séquence de fuite jouable (1 à 3 minutes) : conduite en vue intérieure avec une poursuite si l'alarme a sonné, ou fuite calme si personne n'a rien vu. La fuite dépend du choix fait à la préparation.
6.5 Fin de mission et notation

* Rang de A à S, selon : la valeur du butin, la discrétion, le temps et les objectifs bonus.
* Trois objectifs bonus par mission :
   * Butin secret : un objet rare caché dans le lieu ;
   * Aucune alerte : finir sans que l'alarme ne sonne ;
   * Personne de blessé : aucun garde, policier ni civil blessé ou tué.
* Écran de bilan : butin, rang, bonus réussis, meilleur score, argent gagné, et ce que Harlow a appris (indices laissés).

7. Systèmes de jeu
7.1 Gardes (IA très réaliste)

* Perception : cône de vision (réduit dans l'ombre, élargi sous la lumière), ouïe (pas, course, coups de feu, perceuse, verre brisé).
* États : calme → suspicion (« ? » discret) → recherche → alerte. Ils suivent les bruits, vérifient les portes ouvertes, trouvent les corps et les collègues assommés, font des contrôles radio réguliers : un garde qui ne répond pas déclenche une recherche.
* Ils appellent des renforts et peuvent déclencher l'alarme depuis des boîtiers muraux.
* Rondes différentes de jour et de nuit, avec une part d'aléatoire.

7.2 Civils et otages

* De jour surtout, il y a des civils (personnel, visiteurs, invités).
* On peut prendre des otages : ils ralentissent l'assaut de la police (les vagues arrivent plus lentement et la police négocie avant d'entrer). Blesser un otage fait échouer l'objectif bonus et augmente fortement la menace d'Harlow.

7.3 Police

* Quand l'alarme sonne : un chrono s'affiche (temps avant l'arrivée de la police), puis des vagues d'assaut de plus en plus fortes tant que le joueur reste. Harlow arrive avec la deuxième vague.

7.4 Armes (années 60)

* Armes à feu d'époque : revolver, pistolet, mitraillette, fusil à pompe, fusil.
* Armes silencieuses : pistolet à silencieux, couteau.
* Non létales : pistolet tranquillisant, matraque, assommer par derrière.
* Explosifs : dynamite et charges pour les coffres et les murs, grenades fumigènes.
* Balistique crédible : recul, dispersion, rechargements réalistes, sons distincts et puissants, impacts sur les matériaux (bois, métal, verre, marbre).

7.5 Santé

* Régénération : la santé remonte après quelques secondes à couvert, comme dans les FPS modernes. Les dégâts reçus restent élevés pour garder la tension.

7.6 Gadgets

* Crochets de serrure (mini-jeu à la manette, avec vibrations), coupe-fils (alarmes et caméras), lampe et miroir (éclairer, regarder sous les portes et derrière les angles), stéthoscope (aide à trouver la combinaison quand on a un indice partiel).

7.7 Butin

* Argent liquide, bijoux et diamants, œuvres d'art (tableaux, sculptures), lingots d'or. Plus le butin est lourd, plus le sac ralentit le joueur.

7.8 Progression

* L'argent sert à acheter des armes et munitions, des gadgets et leurs améliorations (perceuse plus rapide, crochets plus fiables), des tenues et déguisements, et à améliorer la planque.
* Arbre de talents (points gagnés selon le rang) : discrétion, crochetage, tir, endurance.
* Sauvegarde automatique de la progression (`localStorage` avec gestion d'erreur, plus export/import d'un fichier de sauvegarde).

7.9 Rejouabilité

* Placement aléatoire des gardes, caméras, codes et butin secret à chaque partie (dans une liste de positions prévues pour chaque mission).
* Niveaux de difficulté : normal, difficile, légendaire.
* Chemins multiples : plusieurs entrées, plusieurs routes vers le coffre, plusieurs sorties.
* Classement des scores local par mission.

7.10 Musique et son

* Musique dynamique qui change selon la situation : jazz tendu (contrebasse, cuivres) pendant l'infiltration, orchestre d'action façon film d'espionnage des années 60 quand l'alarme sonne, surf rock pendant la fuite.
* Musiques libres de droits ou générées, listées dans `ASSETS.md`.
* Son spatialisé (pas, voix des gardes, alarmes, sirènes qui se rapprochent).

8. Les 3 missions de la première version
Mission 1 — « La Villa Castellane » (tutoriel discret)

* Lieu : une villa de millionnaire sur les hauteurs de Sunset City : jardin, piscine, salon, bureau, galerie privée et coffre mural.
* Objectif final : voler la collection privée (bijoux et une petite œuvre d'art) dans la galerie et le coffre du bureau.
* Entrées : portail principal (déguisé en serveur lors d'une réception, de jour), mur du jardin (de nuit), toit par la véranda.
* Fuite : voiture garée en contrebas, descente sinueuse de la colline.
* Butin secret : une montre en or cachée dans la chambre principale.
* Rôle : apprendre les bases (déplacements, crochetage, coupe-fils, sacs, code du coffre, déguisement, fuite).

Mission 2 — « Le Musée Royal »

* Lieu : un musée d'art en ville, avec un hall en marbre, des galeries, une salle des sculptures, une salle de sécurité et une réserve en sous-sol.
* Objectif final : voler le diamant exposé dans la grande salle (vitrine protégée par alarme et capteurs de pression) et, si possible, un tableau de maître.
* Entrées : verrière du toit, quai de livraison (déguisé en technicien), égouts vers la réserve.
* Fuite : par les toits jusqu'à une voiture, ou par le quai de livraison en camionnette.
* Butin secret : une statuette ancienne dans la réserve.

Mission 3 — « Le Paquebot » (grand final)

* Lieu : un paquebot de luxe amarré ou en mer, avec ses ponts extérieurs, sa salle de bal, ses coursives et la chambre forte du commissaire de bord.
* Objectif final : vider la chambre forte (lingots d'or et bijoux des passagers).
* Entrées : passerelle d'embarquement (déguisé en garçon de cabine), échelle de coupée depuis un canot, cheminée de service.
* Fuite : canot rapide en mer, avec une poursuite par la police maritime si l'alarme a sonné.
* Butin secret : le collier de la passagère la plus riche, dans sa suite.
* Harlow est à bord dès le début (il se doute de quelque chose) et patrouille comme un garde spécial.

9. Architecture technique

```
src/
  core/        (boucle de jeu, rendu, post-traitement, réglages qualité, entrées manette, audio, sauvegarde)
  player/      (contrôleur FPS, mains et armes en vue FPS, mouvements, santé, inventaire)
  ai/          (gardes, civils, otages, police, Harlow : perception, états, navigation)
  systems/     (alarme, détection, déguisements, butin et sacs, coffres, gadgets, notation)
  missions/    (une mission = un dossier : scène, données, script)
  hub/         (la planque et ses menus)
  vehicles/    (séquences de fuite)
  ui/          (HUD minimal, menus, bilan, sous-titres)
  data/        (armes, gadgets, talents, dialogues, prix)
```

Point essentiel : les missions sont pilotées par des données. Chaque mission est un dossier `missions/<id>/` avec :

* la scène (`scene.glb` + lightmaps) ;
* un fichier `mission.json` : objectif, entrées, points de fuite, positions possibles des gardes, caméras, codes et butins, rondes jour/nuit, butin secret, valeurs pour la notation, répliques ;
* un éventuel `mission.ts` pour les événements spéciaux.

Ajouter une nouvelle mission ne doit jamais demander de toucher au moteur. Écris un `missions/README.md` qui m'explique comment en ajouter une.
Navigation de l'IA : navmesh par mission (par exemple `three-pathfinding` ou `recast-navigation`).
10. Plan de développement par jalons
La priorité est le rendu réaliste : le premier jalon doit déjà être beau.

1. Jalon 1 — Le rendu de la villa : projet Vite + Three.js + Rapier, la villa de la mission 1 construite et éclairée de façon réaliste (jour et nuit), contrôleur FPS fluide à la manette PS5, mains gantées visibles, réglages qualité/performance, 60 images/s sur le MacBook Neo. Objectif : se promener dans la villa et se dire « waouh ».
2. Jalon 2 — Mouvements et interactions : s'accroupir, ramper, se pencher, escalader, glisser ; portes, crochetage, coupe-fils, lampe et miroir.
3. Jalon 3 — Les gardes : IA complète (perception, états, rondes, contrôles radio, corps découverts), assommer, alarme.
4. Jalon 4 — Armes et combat : armes d'époque, silencieuses, non létales, explosifs, santé qui se régénère, police (chrono puis vagues).
5. Jalon 5 — Mission 1 complète : préparation au tableau (entrée, matériel, heure, fuite), déguisement, coffre (code, perceuse, explosif), sacs de butin, fuite jouable en voiture, bilan avec rang de A à S et bonus.
6. Jalon 6 — La planque et la progression : planque en 3D, achats, arbre de talents, sauvegarde, cinématique d'Harlow entre les missions.
7. Jalon 7 — Mission 2 : le musée.
8. Jalon 8 — Mission 3 : le paquebot, avec Harlow à bord.
9. Jalon 9 — Finitions : musique dynamique, voix, difficultés, placement aléatoire, classement des scores, optimisation finale.

11. Ce que j'attends maintenant

1. Crée le projet, son architecture, `GAME_DESIGN.md` (ce document), `ASSETS.md` et `missions/README.md`.
2. Fais le jalon 1. Prends des captures d'écran de jour et de nuit dans la villa, vérifie-les toi-même et améliore ce qui ne fait pas réaliste.
3. Montre-moi les captures, dis-moi comment lancer le jeu et ce que je dois tester à la manette.