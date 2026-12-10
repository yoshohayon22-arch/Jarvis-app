# SUNSET CITY — Document de game design

> Jeu de braquage open world cartoon 3D, jouable dans le navigateur.
> Ce document est la référence du projet : à relire avant chaque jalon. (Version 3 : style « Formes fortes », manette PS5, vue 1re/3e personne, 5 quartiers, planque, armes, équipe.)

## 1. Ton rôle

Tu es un développeur de jeux vidéo senior, spécialiste de Three.js et du jeu 3D dans le navigateur. Tu construis avec moi un jeu open world 3D en style cartoon, jouable dans le navigateur, par jalons. À chaque jalon, le jeu doit être jouable et testable avant de passer au suivant. Tu ne codes jamais tout d'un coup.
Règles de travail :

- Avant chaque jalon, annonce en quelques lignes ce que tu vas construire, puis code-le.
- À la fin de chaque jalon : lance le jeu, vérifie qu'il n'y a aucune erreur dans la console, et dis-moi exactement quoi tester (touches, ce que je dois voir).
- Écris du code propre, modulaire, commenté en français, facile à étendre (je vais ajouter des missions moi-même plus tard).
- Fais un commit git à la fin de chaque jalon validé.
- Si un choix technique a plusieurs options raisonnables, prends la plus simple qui donne un beau résultat, et dis-moi ce que tu as choisi.
- Ne télécharge rien de douteux : uniquement des paquets npm connus et des assets sous licence libre (CC0 de préférence, ex. Kenney, Quaternius, Poly Pizza), et note la source de chaque asset dans `ASSETS.md`.

## 2. Le concept en une phrase

Johnny Ace, un jeune braqueur débutant accro à l'adrénaline et aux plans parfaits, enchaîne les casses dans Sunset City, une ville cartoon des années 60 inspirée de Las Vegas et Miami, avec son ami d'enfance Tony « Clé » Russo, pendant que l'obstiné inspecteur Frank Harlow le traque.

## 3. Direction artistique

- Style : 3D cartoon stylisé, pas réaliste, mais pas enfantin. Références de ton : Sea of Thieves, Borderlands (en moins violent), Sly Cooper, l'ambiance d'Ocean's Eleven et de Catch Me If You Can.
- Rendu : toon shading (`MeshToonMaterial` ou shader cel-shading), contours noirs légers (outline), couleurs saturées, ombres douces.
- Palette : rose néon, turquoise, orange coucher de soleil, jaune moutarde, crème. Ciel dégradé coucher de soleil.
- Ville : palmiers, enseignes au néon, motels, diners, casinos, voitures vintage aux formes arrondies, bord de mer avec une promenade.
- Personnages — style « Formes fortes » (choix validé) : cartoon arrondi avec contours noirs épais, grosses mains et têtes expressives. Chaque personnage est construit sur une forme simple dominante, reconnaissable de loin même en silhouette noire :
  - Johnny = triangle inversé : épaules très larges, taille très fine, longues jambes fines, tête en forme de « médiator » (menton pointu).
  - Tony = boule : corps presque sphérique, tête enfoncée dans les épaules, petites jambes trapues, bras épais.
  - Harlow = rectangle : imperméable en long rectangle aux coins arrondis, tête rectangulaire, chapeau à sommet plat, posture raide.
  - Les poses et animations doivent jouer sur ces formes (Johnny se déhanche et frime, Tony roule et s'agite, Harlow reste droit et rigide).
  - Le design détaillé de chaque personnage est dans la section 5 et doit être respecté à la lettre. Les maquettes de référence sont dans le dossier `references/` si je les y ai ajoutées.
- Ambiance sonore : jazz / swing / surf rock des années 60 (musiques libres de droits), sons de voiture, sirènes cartoon.
- Interface : typographie rétro années 60 (Google Fonts, ex. Bungee, Righteous ou Monoton pour les titres), cartes et menus façon affiches vintage.

## 4. Stack technique

- TypeScript + Vite + Three.js
- Physique : Rapier (`@dimforge/rapier3d-compat`) pour les collisions, le personnage et les voitures.
- Audio : Howler.js ou l'API audio de Three.js.
- Interface (HUD, menus) : HTML/CSS par-dessus le canvas.
- Sauvegarde : `localStorage` (argent, missions terminées, équipe, planque), avec gestion d'erreur si indisponible.
- Performance : viser 60 images/s sur un MacBook récent. Instancing pour les objets répétés (palmiers, lampadaires, fenêtres), LOD simple, ombres limitées.
- Contrôles : clavier + souris (ZQSD et WASD, souris pour la caméra) et manette PS5 (DualSense) obligatoire, jouable entièrement à la manette dès le jalon 1.
  - Utiliser la Gamepad API du navigateur (la DualSense se connecte en Bluetooth ou USB au Mac). Gérer la connexion et la déconnexion à chaud.
  - Afficher les icônes PlayStation (✕ ○ □ △, L1/R1, L2/R2) dans l'interface et les tutoriels quand la manette est utilisée, et les touches clavier sinon (bascule automatique selon le dernier périphérique utilisé).
  - Schéma de base : stick gauche = déplacement, stick droit = caméra, ✕ = sauter / action, □ = interagir / monter en voiture, ○ = s'accroupir / discrétion, △ = changer de vue (1re / 3e personne), L2 = viser, R2 = tirer / accélérer en voiture, L2 en voiture = freiner, L1/R1 = changer d'arme, croix directionnelle = roue de commandes pour Tony, Options = menu pause, pavé tactile = plan / carte.
  - Zone morte réglable sur les sticks, et vibrations (si le navigateur les prend en charge) pendant les tirs, les chocs en voiture et les alarmes.
  - Tous les menus (planque, tableau des plans, garage, garde-robe) doivent être navigables à la manette.

### Architecture des dossiers proposée

```
src/
  core/        (boucle de jeu, scène, caméra, input, audio, sauvegarde)
  world/       (ville, quartiers, bâtiments, jour/nuit, piétons, trafic)
  characters/  (personnages : squelette commun, animations, un fichier par style)
  player/      (Johnny : déplacements, interactions)
  vehicles/    (voitures conduisibles)
  police/      (niveau de recherche, IA des policiers, Harlow)
  heists/      (système générique de braquage)
  missions/    (une mission = un fichier de données + scripts)
  crew/        (équipiers et leurs talents)
  ui/          (HUD, menus, carte, dialogues)
  data/        (textes, dialogues, configuration)
```

Point essentiel : les missions doivent être pilotées par des données. Ajouter un nouveau casse = créer un nouveau fichier dans `missions/` (cible, lieu, gardes, caméras, butin, dialogues, conditions), sans toucher au moteur. Écris un fichier `missions/README.md` qui m'explique comment ajouter une mission moi-même.

## 5. Histoire et personnages

### Johnny Ace (le joueur)

Débutant dans le milieu, il veut se faire un nom. Il ne braque pas par besoin, mais par goût du jeu : l'adrénaline, le plaisir de préparer un plan parfait et de le voir fonctionner. Charmeur, sûr de lui, un peu frimeur.
Design — le gentleman élégant des années 60, façon Rat Pack :

- Costume ajusté bleu nuit à fines rayures, chemise blanche, cravate fine.
- Cheveux bruns, coiffés en arrière.
- Accessoire fétiche : un chapeau fedora (assorti au costume, avec un ruban), qu'il ajuste d'un geste avant chaque casse.
- Forme de base : triangle inversé. Silhouette élancée, démarche assurée, sourire en coin, clin d'œil.
- Pose de référence : jambes croisées, une main dans la poche, l'autre qui touche le bord du fedora légèrement penché.

### Tony « Clé » Russo (premier complice)

Ami d'enfance de Johnny. Le technicien : il coupe les alarmes, neutralise les caméras et ouvre les coffres. Bavard, nerveux, drôle, fidèle. Il commente l'action par radio pendant les casses.
Design — le costaud au grand cœur :

- Carrure massive (épaules larges, contraste fort avec la silhouette fine de Johnny).
- Blouson en cuir marron ou noir, tee-shirt en dessous, jean.
- Ceinture à outils bien visible : clés, tournevis, pince coupante, lampe torche.
- Forme de base : boule. Cheveux noirs en bataille, barbe de trois jours, gros nez rond.
- Expression bonhomme, sourcils inquiets, une goutte de sueur pendant les casses.
- Pose de référence : sa grosse clé à molette posée sur l'épaule.

### Inspecteur Frank Harlow (le rival)

Flic obstiné et méthodique, toujours une tasse de café à la main.
Design — le flic à l'ancienne :

- Long imperméable beige, col relevé.
- Chapeau assorti, légèrement enfoncé sur les yeux.
- Forme de base : rectangle. Visage long et carré, gros sourcils froncés, yeux plissés, favoris gris, mine fatiguée mais déterminée.
- Pose de référence : raide, il pointe le doigt vers Johnny, le gobelet de café fumant dans l'autre main.

Il apparaît entre les missions (coups de fil, journaux, apparitions sur les lieux) et devient de plus en plus dangereux au fil des casses. Running gag : il arrive toujours juste trop tard.

### Structure narrative

- Pas de vraie fin : le jeu est une suite de casses de plus en plus ambitieux. De nouvelles missions seront ajoutées au fur et à mesure.
- Une réputation monte avec chaque casse réussi et débloque des cibles plus grosses et de nouveaux équipiers.
- Le journal de Sunset City (une une de journal à l'écran après chaque casse) raconte les exploits de Johnny et les déclarations de Harlow.

## 5 bis. Personnages en 3D et choix du style

Les maquettes de tous les personnages sont dans `references/personnages/` (SVG, plus `Apercu de tous les personnages.png`). Le joueur **choisit le style** qu'il préfère.

**Les 19 styles**

- **9 trios** (`Trios (Johnny, Tony, Harlow)/`, chacun avec `johnny.svg`, `tony.svg`, `harlow.svg`) :
  - A-retro-geometrique : formes plates et anguleuses, sans contours (`flatShading`) ;
  - B-cartoon-arrondi : grosses têtes, grandes mains, contours épais (coque inversée) ;
  - B1-arrondi-elegant : comme B, en plus grand, contours fins ;
  - B2-arrondi-bd-ombre : comme B, avec une ombre tranchée (toon 2 tons, contour épais) ;
  - B3-arrondi-neon : comme B, avec des reflets rose et turquoise sur les bords (rim light Fresnel) ;
  - C-noir-stylise : silhouettes très allongées, moitié du corps dans l'ombre (toon 2 tons très contrasté) ;
  - N1-formes-fortes : Johnny = triangle, Tony = boule, Harlow = rectangle, contour épais ;
  - N2-figurine-vinyle : têtes énormes, rendu lisse et brillant (`MeshPhysicalMaterial` + clearcoat) ;
  - N3-rubber-hose : membres en tuyaux souples, gants blancs, yeux en part de tarte.
- **10 styles de Johnny seul** (`Johnny - 10 styles/`) : 01 animation douce, 02 low-poly, 03 cubique, 04 grosse tête, 05 caricature, 06 élancée, 07 renard, 08 ligne claire, 09 minimaliste flottant, 10 héroïque.

**Règles de design** : chaque SVG est regardé puis reproduit en 3D au plus près (proportions, couleurs, silhouette, accessoires). Johnny : costume bleu nuit à fines rayures, chemise blanche, cravate fine bordeaux, cheveux bruns en arrière, fedora bleu nuit à ruban doré. Tony : blouson de cuir marron, tee-shirt crème, jean, ceinture à outils (clé, tournevis, pince), cheveux noirs, barbe de trois jours. Harlow : imperméable beige au col relevé, ceinture, chapeau beige, favoris gris, gobelet de café. **Aucun personnage ne sourit** : bouche neutre et sérieuse.

**Architecture** (`src/characters/`)

- `styles/` : un fichier par style ; chacun exporte une fonction qui construit le personnage demandé (`johnny`, `tony`, `harlow`). Le catalogue est `styles/index.ts`.
- `Rig.ts` : squelette commun à tous les styles, avec les mêmes pièces nommées : `root`, `torso`, `head`, `hat`, `armL`, `armR`, `handL`, `handR`, `legL`, `legR`, `footL`, `footR` (plus les articulations internes hanches, coudes et genoux). Une pièce dont le style n'a pas besoin reste vide.
- `Animator.ts` : les animations (marche, course, saut, accroupi, pose, geste du chapeau, clignements ; visée et conduite plus tard) n'agissent que sur ces pièces : elles marchent avec tous les styles.
- `CharacterModel.ts` : changer de style remplace seulement le modèle visuel, sans recharger la scène. La capsule de collision est la même pour tous : le style ne change rien au gameplay.
- Matériaux et textures mis en cache et partagés ; les détails plats (visage, plastron, cravate) sont recopiés des tracés SVG et projetés sur les volumes (décalcomanies).
- Les styles « sans contour » sont exclus du contour cartoon par un masque dans le rendu.
- Les styles « avec contour » dessinent leur propre trait d'encre (coque inversée : une copie noire, gonflée, vue de l'intérieur, autour de chaque volume). Son épaisseur est fixe et suit celle du trait de la maquette (épais pour grosse tête ou héroïque, fin pour ligne claire). Il se voit aussi dans l'écran de choix, et le contour du moteur ne s'y ajoute pas.
- La rayure tennis du costume est calculée dans le shader (pas de texture) : elle suit les bras et les jambes et se fond proprement au loin.
- Les membres sont des capsules dont les bouts ronds sont centrés sur les articulations : genoux et coudes restent lisses quand ils plient.
- Les couleurs des personnages sont compensées pour le tone mapping Neutral du jeu : la face éclairée a la couleur exacte du SVG.

**Constructeur SVG → 3D (les 9 trios, `svgModel.ts`)**

Pour les 27 personnages des trios, le modèle est construit directement à partir du SVG (copié dans `src/characters/svg/<trio>/`), au lieu d'être modelé à la main. C'est l'option la plus simple qui reste fidèle aux dessins : la forme vient du SVG, le code ne dit que *quel élément devient quel volume*.

- Le SVG est monté invisible dans la page : le navigateur calcule la géométrie de chaque forme (position, boîte, couleur héritée, contour).
- Chaque personnage est décrit par une petite fiche (`styles/trio-specs.ts`) : pour chaque élément du SVG (repéré par son numéro d'ordre), le volume qu'il devient et la pièce du squelette qui le porte.
- Volumes : `sweep` (silhouette découpée en tranches, chaque tranche devient un anneau elliptique : torse, tête, manteau), `disc` (bord de chapeau), `slab` (pièce plate posée sur la surface : revers, poche), `rod` (tige : tournevis), `wrap` (anneau qui épouse un volume : ceinture, ruban du chapeau).
- Bras et jambes sont refaits en capsules pendantes (mêmes largeur et longueur que le dessin), pour que les animations communes fonctionnent.
- Tout le reste (yeux, nez, sourcils, boutons, rayures, outils) est peint par le navigateur à partir du SVG lui-même puis projeté sur le volume qui le porte (décalcomanie). Les yeux sont à part pour cligner.
- Les bouches souriantes sont remplacées par un trait droit.
- Un « look » par trio règle le rendu : toon (rampe de lumière), vinyle (brillant, clearcoat), facettes (A), épaisseur et couleur de l'encre, liseré néon rose/turquoise (B3).
- Pour retrouver les numéros d'élément d'un SVG : les formes sont comptées dans l'ordre du document, sans `defs`, `pattern`, `clipPath`, `filter`, `symbol`, `mask` ni le rectangle de fond (`width="100%"`).
- Écarts connus : les poses du dessin (main au chapeau, bras tendu, clé levée) deviennent des bras pendants ; l'ombre tranchée en deux moitiés de B2 et C est rendue par le toon 2 tons, pas par une découpe nette.

**Choix du style par le joueur**

- Écran « Choisis ton style » au premier lancement : carrousel des 19 styles (les 9 trios, puis les 10 styles de Johnny), modèle 3D qui tourne lentement, nom du style. Pour un trio, Johnny, Tony et Harlow sont côte à côte.
- Trio choisi → toute l'équipe prend ce style. Style de Johnny seul → Tony et Harlow gardent le style N1-formes-fortes.
- Accessible ensuite à tout moment dans le menu pause (« Apparence ») et, au jalon 7, dans la garde-robe de la planque.
- Souris, clavier (← → / Q D, Entrée, Échap) et manette PS5 (L1 / R1 ou stick gauche pour changer, ✕ valider, ○ annuler).
- Choix sauvegardé dans le navigateur (`localStorage`, avec gestion d'erreur) et relu au lancement suivant.

**Avancement**

| Étape | État |
|---|---|
| 1 — Architecture, écran de choix, styles johnny-02 low-poly, johnny-03 cubique, johnny-09 minimaliste flottant | ✅ validée |
| 2 — Les 7 autres styles de Johnny (01, 04, 05, 06, 07, 08, 10) | ✅ validée |
| 3 — Les 9 trios (Johnny, Tony, Harlow) | ✅ validée |

## 6. Sunset City (la ville)

Une seule grande ville inventée, inspirée de Las Vegas et Miami. Taille raisonnable : quelques quartiers bien remplis plutôt qu'une carte immense et vide. Cinq quartiers (on commence par le centre-ville, les autres arrivent ensuite) :

1. Centre-ville — banques, bijouteries, boutiques, commissariat. (Jalon 1)
2. Le Strip — casinos, hôtels, enseignes au néon, et le club de jazz qui cache la planque.
3. Le Port — docks, entrepôts, contrebande de la mafia, bateaux.
4. Les beaux quartiers — villas de millionnaires, piscines, collections d'art.
5. Le quartier populaire — diners, garages, motels, ruelles.

Éléments vivants : cycle jour/nuit (avec les néons qui s'allument le soir), piétons simples qui se promènent, voitures qui circulent, panneaux et enseignes.

### Activités en dehors des casses

- Casino : poker, roulette, machines à sous (mini-jeux simples).
- Petits boulots louches : livraisons, contrebande, pour gagner de l'argent entre deux casses.
- Courses de rue : courses de voitures contre des pilotes de la ville.
- Repérage photo : espionner les cibles et les prendre en photo (les photos alimentent le tableau des plans).

### Véhicules

- Johnny a sa propre voiture, qu'il améliore au garage de la planque (moteur, blindage, couleur), et il peut voler n'importe quel véhicule dans la rue.
- Types : voitures américaines des années 60 (berlines, décapotables, muscle cars), motos et scooters, utilitaires (camionnette de Tony, camions, taxis), bateaux au port, voitures de police (qui poursuivent et qu'on peut voler).
- Conduite arcade : dérapages faciles, sensations fun, avec des dégâts visibles (carrosserie cabossée, fumée, phares cassés), mais jamais punitifs.

### Musique et son

- Radio dans les voitures avec plusieurs stations (jazz, surf rock, soul, rock'n'roll) et un animateur qui commente l'actualité des casses de Johnny.
- Musique dynamique : calme pendant le repérage, tendue pendant le casse, explosive pendant la course-poursuite.
- Groupe de jazz qui joue réellement dans le club au-dessus de la planque.
- Voix des personnages : Tony à la radio pendant les missions, Harlow au mégaphone pendant les poursuites (au début, des bulles de texte avec des sons « bla-bla » cartoon suffisent).

## 7. Boucle de jeu

Chaque casse se joue en trois phases, librement, en open world :

1. Repérage : Johnny se promène dans la ville, entre dans le bâtiment visé, observe. Il peut « marquer » des éléments (gardes, caméras, coffres, sorties) avec une touche, comme un appareil photo. Les éléments marqués apparaissent sur le plan du casse.
2. Préparation : à la planque, sur un tableau de liège avec photos et ficelles rouges, le joueur choisit son approche, son équipe et son matériel (déguisement, outils, voiture de fuite).
3. Exécution : le joueur mène le casse comme il veut — discret de nuit, de jour déguisé, ou en force. Ensuite, fuite et course-poursuite avec la police.

Après le casse : récompense en argent, une du journal, gain de réputation.

### Caméra

- Au choix du joueur : troisième personne (derrière Johnny) ou première personne, avec une touche pour basculer à tout moment.

### La planque : l'arrière-salle d'un club de jazz

Une base secrète derrière le club de jazz du Strip. Le joueur s'y promène librement, et chaque élément est utilisable, pas juste décoratif :

1. Le mur d'armes rétro : Johnny y prend ses armes et les équipe pour de vrai avant chaque casse.
2. L'ordinateur à bandes des années 60 : l'outil de piratage (voir plus bas).
3. Le tableau des plans : photos, fils rouges, plan de la cible ; on y choisit l'approche, l'équipe et le matériel.
4. L'atelier de Tony : fabrication et amélioration de gadgets.
5. Le garage secret : voitures de fuite, améliorations de la voiture de Johnny.
6. La garde-robe de déguisements : costumes pour s'infiltrer (livreur, serveur, agent de sécurité, etc.). La planque s'agrandit et s'améliore avec l'argent des casses.

### Armes

Un mélange de létal et de non létal, pour choisir entre la manière douce et la manière forte à chaque casse :

- Rétro classiques : revolver, mitraillette type Thompson, fusil à pompe.
- Non létales : pistolet tranquillisant, matraque, grenade fumigène.
- Rendu cartoon : pas de sang, les ennemis touchés tombent comme dans un dessin animé (étoiles, K.O.). Utiliser des armes bruyantes fait monter le niveau de recherche plus vite.

### L'ordinateur de piratage

Pendant les casses, c'est Tony qui le pilote depuis la camionnette ; Johnny lui donne des ordres (via une roue de commandes). Il permet de :

- couper les caméras et les alarmes à distance ;
- repérer les gardes sur un plan (affichés sur la mini-carte) ;
- ouvrir les portes électroniques. Chaque action prend quelques secondes et a un temps de recharge, pour garder de la tension.

### Police et Harlow

- Niveau de recherche en étoiles (1 à 5, comme dans GTA) : plus Johnny fait de bruit, plus il y a de policiers (à pied, en voiture, barrages). On le fait baisser en se cachant hors de vue.
- Harlow, double menace :
  - à partir de 3 étoiles, il débarque en personne et poursuit Johnny ;
  - entre les casses, il enquête : plus Johnny laisse d'indices (témoins, caméras non coupées, voiture repérée), plus Harlow se rapproche de la planque (jauge de « soupçon » visible).
- Discrétion : cônes de vision des gardes et des caméras, indicateur de détection (« ? » puis « ! » au-dessus des têtes), zones d'ombre.

### Argent du butin

Il sert à tout à la fois : améliorer la planque, débloquer armes et gadgets, acheter voitures et costumes, recruter de nouveaux membres.

### L'équipe

- Tony au départ (technicien, ordinateur, alarmes, coffres simples).
- Cinq recrues à débloquer : le pilote (fuites et poursuites), la ou le beau-parleur (distraire les gardes, infiltration déguisée), le gros bras (manière forte, neutraliser les gardes), le perceur de coffres (coffres les plus difficiles), le tireur d'élite (couverture depuis les toits).
- Avant chaque casse, le joueur choisit 2 ou 3 recrues selon son plan. Plus l'équipe est grande, plus il faut partager le butin.
- Les recrues gagnent de l'expérience à chaque casse et deviennent meilleures dans leur spécialité.

## 8. Première mission : « Le Coup de la Bijouterie »

- Cible : la bijouterie Diamond Row, en plein centre-ville.
- Équipe : Johnny + Tony.
- Contenu : 1 vendeur, 1 garde, 2 caméras, 1 vitrine principale, 1 coffre dans l'arrière-boutique, 1 alarme reliée au commissariat.
- Approches possibles (toutes valides) :
  - Nuit, discret : entrer par la ruelle, Tony coupe l'alarme (mini-jeu de fils), éviter le garde de nuit, ouvrir le coffre.
  - Jour, déguisés : se faire passer pour des clients, Tony neutralise les caméras depuis la camionnette, distraction, vol rapide.
  - En force : on fonce, alarme immédiate, course-poursuite garantie.
- Mini-jeux de Tony : couper les fils de l'alarme, crocheter le coffre (simples, 10-20 secondes).
- Fin : fuite en voiture jusqu'à la planque, une du journal, Harlow arrive sur les lieux et jure d'attraper « le fantôme du centre-ville ».
- Tutoriel intégré : cette mission apprend les bases (déplacement, repérage, marquage, discrétion, conduite, fuite) via les répliques de Tony à la radio.

## 9. Plan de développement par jalons

Respecte cet ordre. Chaque jalon doit être jouable.

1. Jalon 1 — Johnny dans la ville : projet Vite + Three.js + Rapier, un pâté de maisons du centre-ville en style cartoon (formes simples mais belles, toon shading, coucher de soleil), Johnny contrôlable (marcher, courir, sauter) avec son design définitif (costume bleu nuit à rayures, fedora, cheveux bruns en arrière) dès le départ, même si le modèle reste simple, caméra à la troisième personne fluide avec collisions, contrôle complet au clavier-souris et à la manette PS5. Objectif : que ce soit déjà agréable de se balader.
2. Jalon 2 — Ville vivante : agrandir le centre-ville, cycle jour/nuit avec néons, piétons simples, mini-carte, musique d'ambiance.
3. Jalon 3 — Voitures : monter dans une voiture vintage, conduite arcade fun (dérapages), trafic simple.
4. Jalon 4 — Discrétion : gardes et caméras avec cônes de vision, indicateur de détection, marquage en mode repérage.
5. Jalon 5 — La bijouterie : intérieur de Diamond Row, mission complète avec les trois approches et les mini-jeux de Tony, dialogues radio.
6. Jalon 6 — Police : niveau de recherche, policiers à pied et en voiture, course-poursuite, se cacher pour perdre la police.
7. Jalon 7 — Planque et progression : planque avec tableau de préparation, argent, réputation, sauvegarde, une de journal après chaque casse, Harlow entre les missions.
8. Jalon 8 — Système de missions extensible : finaliser le format de données des missions, écrire `missions/README.md`, et créer une 2e mission d'exemple courte pour prouver que le système marche.
9. Ensuite : les autres quartiers, les véhicules supplémentaires (motos, bateaux), les activités (casino, courses, petits boulots), les recrues, la radio, puis les casses suivants.

### Ordre des casses (fixe, du plus petit au plus gros)

1. La bijouterie Diamond Row (centre-ville) — tutoriel.
2. La villa d'un millionnaire et sa collection d'art (beaux quartiers).
3. Le fourgon blindé, attaqué pendant son trajet en ville.
4. L'entrepôt de contrebande de la mafia (port).
5. La salle des coffres de la banque du centre-ville.
6. Le train de marchandises ou le bateau chargé d'or.
7. Grand final : la salle de comptage du casino du Strip. D'autres casses pourront être ajoutés ensuite grâce au système de missions.

## 10. Ce que j'attends maintenant

Commence par le jalon 1 :

1. Crée le projet et son architecture.
2. Crée le fichier `GAME_DESIGN.md` avec le contenu de ce document s'il n'existe pas déjà, pour que tu puisses toujours t'y référer.
3. Construis le jalon 1 et dis-moi comment le lancer et quoi tester.

## 11. Suivi des jalons

| Jalon | État | Notes |
|---|---|---|
| 1 — Johnny dans la ville | ✅ livré (v2 : manette PS5, « Formes fortes », vue 1re/3e personne) | Voir `README.md` (« Ce qui existe ») |
| 2 — Ville vivante | ✅ livré | 9 pâtés + ceinture, cycle jour/nuit, néons, 48 piétons, mini-carte et plan, jazz procédural |
| 3 — Voitures | ✅ livré | Voiture de Johnny + 39 voitures garées + 14 dans le trafic ; conduite arcade, dérapages, chocs et dégâts, vol de voiture |
| 4 — Discrétion | ✅ livré | Ruelle de Diamond Row en zone privée : 2 gardes en ronde, 3 caméras qui balaient ; cônes de vision coupés par les murs, « ? » puis « ! », alarme, appareil photo de repérage |
| 5 — La bijouterie | ✅ livré | Intérieur de Diamond Row (boutique + arrière-boutique), mission complète avec Tony : 3 approches (nuit discrète, jour déguisé, en force), roue de commandes, mini-jeux des fils et du coffre, police à 45 s, fuite jusqu'au Moonlight Jazz, une du journal, Harlow |
| 6 — Police | ✅ livré | Niveau de recherche 1 à 5 étoiles (témoins), 2 patrouilles + renforts, agents à pied, poursuites, arrestation (relâché au commissariat), semer la police (zone de recherche), Harlow au mégaphone dès 3 étoiles, voitures de police volables |
| 7 — Planque et progression | ✅ livré | Moonlight Jazz visitable (club avec trio de jazz, bar, tables) et planque derrière la porte « Privé » : tableau des plans (coups débloqués par la réputation, plan punaisé, approche, matériel, effacer les indices, améliorations), garde-robe, canapé (sieste), magot, radio de la police ; argent, réputation et 6 titres, soupçon de Harlow (patrouille en plus, planque devant le club), bilan après la une, sauvegarde automatique |
| 8 — Système de missions extensible | ✅ livré | Format `MissionDef` (`src/missions/types.ts`), registre, moteur de casse générique (`Heist`), intérieur bâti depuis les données (`StandardInterior`), mode d'emploi `src/missions/README.md` ; 2e mission « Le Saxophone d'or » (Hi-Fi Records) écrite en données seules ; Tony se gare devant la cible choisie au tableau |
| 9 — Le Strip | ✅ livré | 2e quartier, à l'est du centre-ville : la ville passe de 3 à 5 colonnes de pâtés. Boulevard des casinos (teinté de rose sur la carte), 4 casinos et 2 hôtels avec marquise à ampoules en chenillard, tour illuminée, pylône-enseigne et figure animée au sommet ; 2 panneaux « Bienvenue sur le Strip » ; annonce du quartier à l'entrée ; trafic et piétons étendus (20 voitures, 64 piétons) |
| 10 — Première activité : le casino | ✅ livré | Le Royal Flamingo se visite (porte ouverte jour et nuit) : salle de jeu en 3D (20 machines à sous, roulette, table de cartes, bar, caisse grillagée, roue de la fortune, lustres, clients et croupiers animés) ; machine à sous « Flamant d'or » (3 rouleaux, mises 10 → 500 $, ~91 % redistribués) et roulette européenne (rouge/noir, pair/impair, manque/passe, plein ×36) jouées avec l'argent sauvegardé de Johnny ; cocktail au bar ; porte « Privé » de la salle de comptage, gardée (grand final) |
| 11 — Palm Heights, les beaux quartiers | ✅ livré | 3e quartier, à l'ouest du centre-ville : la ville passe à 6 colonnes de pâtés. Villas en trois styles (moderniste des années 60, hacienda à arcades, néo-coloniale à colonnes), chacune avec pelouse rayée, haies taillées, piliers et lanternes, allée, piscine éclairée la nuit, transats et parasol, voiture de luxe volable dans l'allée ; domaine Montclair ceint de murs (portail en fer forgé fermé, caméra, fontaine, demeure à portique de six colonnes, grande piscine, pavillon, cyprès), cible du casse n° 2 ; panneaux « Palm Heights », annonce du quartier, villas au-delà du boulevard ; Johnny monte enfin les bordures de trottoir à petits pas |
| 12 — La villa Montclair (casse n° 2) | ✅ livré | Mission « La Dame au flamant » (réputation 100, de nuit, discrète ou en force) : grille des jardiniers à cadenas dans le mur sud, allée de service, alarme et porte de la cuisine ; rez-de-chaussée visitable en cinq pièces (cuisine, salon, hall à escalier, galerie, bureau) meublées en code ; tableau à découper au cutter (nouveau butin `painting`, cadre vide ensuite), œuf de Fabergé inventé, marine, vitrine de bijoux, coffre du bureau ; 2 gardes (Bruno en enfilade, Marcel) et 2 caméras ; une du journal et bilan. Moteur : emprise libre (`footprint`), plan du tableau décrit par la mission, actions propres à un intérieur, mobilier partagé (`Furnishing`) |
| 13 — Le fourgon blindé (casse n° 3) | ✅ livré | Mission « La paie des dockers » (réputation 180, de jour) : le fourgon de la Bank of Sunset City (inventée) fait sa tournée de 8 h à 20 h autour du pâté central, s'arrête derrière les voitures et devant Johnny, se range au trottoir devant la banque puis devant l'Hôtel Coral ; là, deux convoyeurs (Gus, Rico) descendent 50 s : on crochète l'arrière en douce (diversion de Tony possible) ; ou en force : on le percute en voiture (il appelle la police, file plus vite), il cale à bout de blindage (fumée, warnings), charge sur les portes, 3 s de bips, boum ; mallette de la paie (70 000 $) et trois sacs ; la nuit il dort au garage. Moteur : mission sans bâtiment (`Convoy`, actions du moteur prêtées à un intérieur, pas fixe, chocs de voiture, obstacle mobile pour le trafic), itinéraire dessiné au tableau des plans, étoiles par zone |
| 14 — Le Port | ✅ livré | 4e quartier, au sud du centre-ville : la ville a enfin sa côte (la mer au-delà de la bande de façades sud, avec écume, vaguelettes et horizon dégagé). Le port avance dans l'eau sous le centre-ville : clôture grillagée et deux portails dans l'axe des rues (le principal sous une arche « PORT DE SUNSET CITY », guérite et barrière levée), route de service, quatre hangars en tôle ondulée à toit en voûte (dont l'entrepôt n° 7 « Moretti Import-Export », cible du casse n° 4), piles de conteneurs, deux grues-portiques animées sur leurs rails, cargo « Stella del Sud » amarré (pontée de conteneurs, château, cheminée, amarres, passerelle), remorqueur, bateaux de pêche, vedette, phare à faisceau tournant la nuit, mâts d'éclairage, chariot élévateur en navette, mouettes ; dockers à pied ; berlines noires des Moretti volables ; annonce « ⚓ Le Port », mer et port sur la carte |
| 15 — Les boutiques ouvertes | ✅ livré | 14 bâtiments à enseigne du centre-ville se visitent : Molly's Diner, Café Napoli, Bakery, Barber, Sal's Tailor, Laundromat, Drugstore, Hardware & Tools, Shoes, TV & Radio, hall de l'Hôtel Coral, accueil du Sunrise Motel, salle de rédaction de la Sunset Gazette, hall du Cinéma Royale. Rez-de-chaussée creux, intérieur à thème construit en code (comptoir et tabourets du diner, juke-box, machine à espresso, vitrine à gâteaux, fauteuils de barbier et miroirs, mannequins et rouleaux de tissu, rangées de machines à laver, gondoles, postes de télé et de radio, casiers à clés, ascenseurs, machines à écrire, pop-corn et cordons de velours…). La porte vitrée s'ouvre toute seule devant Johnny aux heures d'ouverture ; fermé, elle reste close et la salle est en veilleuse (« 🔒 … ouvre à N h »). Un commerçant derrière son comptoir suit Johnny du regard et lui répond (E / □). Le panneau d'aide des touches est caché par défaut (H ou le menu pause le rouvrent) |
| 16 — Le QG et le sprint | ✅ livré | **Le QG** sous la tour voisine du Moonlight Jazz (rez-de-chaussée creux), relié à la planque par une porte percée dans son mur sud. **Le garage secret** : porte basculante sur la rue (marquée « LIVRAISONS »), qui s'enroule quand Johnny approche à pied ou en voiture et ne se referme jamais sur une voiture ; emplacement tracé au sol ; au pistolet à peinture, une voiture garée est remise à neuf (bosses, phares, fumée) et repeinte pour 500 $ (la voiture de Johnny garde sa teinte, six au choix, sauvegardée) ; repeindre pendant une poursuite où personne ne voit Johnny fait perdre sa trace à la police. **L'atelier de Tony** : établi, panneau d'outils, étau, Tony qui suit Johnny du regard et vend ses gadgets un par un (Talonnettes à ressort 1 500 $ : saut plus haut ; Semelles de crêpe 2 000 $ : les gardes n'entendent plus Johnny courir ; Souffle de saxophoniste 3 000 $ : sprint 60 % plus long) ; tableau des gadgets qui s'allument. **Le sprint** : Maj (L3) fait sprinter à 10,5 m/s tant qu'il reste du souffle (jauge 💨, environ 5 s, qui se recharge après 0,8 s de repos) ; à bout de souffle, Johnny court seulement (jauge rouge). **Mouvements** : accélération et freinage plus nets, dérapage au demi-tour en pleine course, saut plus haut si on garde la touche (court si on la lâche), chute plus lourde que la montée, saut « tardif » au bord d'un trottoir et saut mémorisé juste avant d'atterrir, virages plus larges en sprint, Johnny penché dans les virages et en sprint (une main retient le chapeau), caméra qui s'élargit en sprint, pas plus espacés. Icône 🔧 QG sur la carte |
| 17 — L'entrepôt des Moretti (casse n° 4) | ✅ livré | Mission « La cargaison des Moretti » (réputation 260, de nuit, discrète ou en force) : l'entrepôt n° 7 du port devient creux (murs de tôle, voûte, portes roulantes verrouillées). Tony attend sur le quai, derrière le hangar ; boîtier d'alarme et porte de service côté quai. Dedans : la **cage grillagée** du coin nord-ouest, fermée par un cadenas à couper (maintenir E), où dort la caisse ouverte **« OLIO D'OLIVA »** pleine de lingots (90 000 $, la cible) ; le **bureau** vitré du coin nord-est et son coffre (la recette de la semaine, 20 000 $) ; une valise de **montres de contrebande** sur une caisse (9 000 $). Quatre rangées de caisses empilées (cachettes), chariot élévateur, table de jeu, lignes peintes au sol, suspensions industrielles. Trois hommes des Moretti (Sal dans l'allée du quai, Nico entre le bureau et la table de jeu, Vito à la cage) et deux caméras ; l'alarme de la zone vaut 2 étoiles. Une du journal, Harlow sur la route de service après le coup |
| 18 — La banque (casse n° 5) | ✅ livré | Mission « Les lingots de la réserve » (réputation 350, de nuit, discrète ou en force) : le rez-de-chaussée de la Bank of Sunset City devient creux. Entrée par la ruelle de Diamond Row (boîtier d'alarme, porte de service « LIVRAISONS »), qui donne sur le couloir de la **chambre forte**. Devant sa **porte ronde** blindée : un **champ de lasers** (y entrer allumé = alarme), commandé par un boîtier dans le **bureau du directeur**. La porte s'ouvre avec la **combinaison** trouvée dans le bureau du directeur (discret) ou à la **perceuse** (6 s, bruyant : les gardiens accourent). Dedans : chariot de **lingots** (150 000 $, la cible), coffrets des clients (30 000 $), liasses (22 000 $) ; le coffre du directeur (12 000 $) en bonus. Hall de marbre à damier, guichets vitrés, espace des employés. Deux gardiens (Walt, Ernie), trois caméras ; l'alarme de la banque vaut **3 étoiles**. Une du journal, Harlow devant les colonnes après le coup |
| 19 — Le bateau de l'or (casse n° 6) | ✅ livré | Mission « Le Bateau de l'or » (réputation 450, de nuit, **contre la montre**) : le cargo *Silver Gull* (inventé) accoste au quai est du port à 19 h et **appareille à 5 h** avec l'or de la réserve. On monte par la passerelle, on coupe l'alarme du rouf, on force la porte de service ; la porte de la **soute** est fermée à clé : la clé est dans la cabine du **capitaine endormi** (pas un bruit). Dans la soute : palette de **caisses d'or** (200 000 $, la cible), sac de pièces (12 000 $) ; coffre de la paie dans la cabine (14 000 $), chronomètre de marine au carré (6 000 $). Trois marins (Rocco, Gus, Nelson), pas de caméra, **3 étoiles**. Moteur : fenêtre horaire (`window`), compte à rebours dans l'objectif, nouvel échec « raté » (la cible est partie, sans soupçon), passages de cloison bornés pour les gardes, navire qui arrive et repart (collisions coupées au large) |
| 20 — Le casino Royal Flamingo (casse n° 7, grand final) | ✅ livré | Mission « Le Casino Royal Flamingo » (réputation 600, discrète ou en force) : la **salle de comptage**, dans la bande du bâtiment derrière le mur du fond de la salle de jeu. Entrée par la porte de service « PERSONNEL », sur la rue de traverse au sud (boîtier d'alarme à côté). Le **vestiaire** des vigiles (casiers, banc, machine à café, dos de la porte « PRIVÉ »), puis le bureau de la **sécurité** : mur d'écrans et **pupitre**, qui coupe les deux caméras de la salle de comptage et lève la **grille d'acier**. Max, le chef de la sécurité, n'en décolle que pour aller au café. Dans la salle : deux tables de comptage, les **chariots de la recette** (300 000 $, la cible), les jetons (25 000 $), les liasses comptées (18 000 $) ; le coffre de la sécurité (15 000 $). Trois gardes (Bruno, Max, Lucky), trois caméras, **3 étoiles**. Les sept casses de l'ordre fixe sont jouables |

### Notes de conception (choix faits pendant le développement)

- Les maquettes `references/` ne sont pas encore dans le dépôt : le design des personnages suit le texte de la section 5.
- Les actions manette qui n'ont pas encore de système derrière (viser, tirer, changer d'arme, roue de Tony) sont déjà branchées et affichent un petit message « arrive au jalon N » : le schéma de contrôle est complet dès le jalon 1.
- Jalon 2 : le centre-ville est un quadrillage de 3 × 3 pâtés (les 26 bâtiments du jalon 1 sont gardés au centre), complété par un remplissage procédural à graine fixe : la ville est la même à chaque partie.
- Jalon 2 : musique et ambiance synthétisées par la Web Audio API (compositions originales), pour éviter toute question de licence et garder le jeu sans téléchargement.
- Jalon 2 : ouvrir le plan de la ville met la simulation en pause.
- Jalon 3 : **conduite arcade « faite main »** plutôt qu'un vrai véhicule à suspensions Rapier : la voiture est un corps dynamique qui glisse à plat (pas de tonneau, pas de roue coincée dans un trottoir), et le jeu fixe lui-même sa vitesse avant, son adhérence latérale et sa rotation. Résultat : réactions immédiates, dérapages faciles au frein à main (ou en accélérant à fond dans un virage), et les murs arrêtent la voiture normalement grâce à la physique.
- Jalon 3 : **dégâts visibles mais jamais punitifs** : les chocs cabossent la carrosserie à l'endroit touché, cassent les phares, puis le moteur fume. La voiture roule toujours.
- Jalon 3 : **trafic sans IA lourde** : les voitures suivent des courbes sur le quadrillage des rues (conduite à droite), ralentissent derrière un obstacle, attendent aux carrefours occupés et klaxonnent si Johnny reste devant elles. Les piétons s'écartent d'un bond devant une voiture qui arrive.
- Jalon 3 : **R3 / T klaxonne en voiture** (à pied, ces touches font ajuster le chapeau) ; **✕ / Espace = frein à main**.
- Jalon 3 : on ne peut voler une voiture du trafic que si elle roule au pas (moins de 15 km/h).
- Jalon 4 : **la discrétion ne compte que dans les zones privées**, signalées par des panneaux « PRIVÉ » et une bande jaune et noire au sol. Ailleurs, la ville reste libre (la police arrive au jalon 6). Première zone : la ruelle de Diamond Row, qui servira à la bijouterie.
- Jalon 4 : **se faire attraper n'est pas punitif** : fondu au noir, le garde raccompagne Johnny à la sortie la plus proche et tout le monde se calme. Sortir de la zone pendant l'alarme, c'est s'échapper.
- Jalon 4 : **détection progressive et lisible** : la jauge d'un garde se remplit selon la distance, la lumière (la nuit, loin des lampes, Johnny est presque invisible ; la lampe torche l'éclaire de près), la posture (accroupi, immobile, en courant, en voiture) et seulement si la ligne de vue vers sa tête ou ses épaules est dégagée (accroupi derrière une caisse, il disparaît). Les gardes entendent aussi Johnny courir près d'eux. Bulle « ? » qui se remplit, puis « ! » et alarme.
- Jalon 4 : **mode repérage = appareil photo** : L2 / clic droit passe en vue subjective zoomée avec un viseur, R2 / clic gauche prend la photo. Ce qui est photographié est marqué : visible à travers les murs (losange), cône toujours affiché, et point sur la mini-carte. Coffres et sorties sont marquables depuis la bijouterie (jalon 5). Les armes passeront sur d'autres touches plus tard.
- Jalon 5 : **la boutique vit avec l'heure** : ouverte de 8 h à 20 h (vendeur Mortimer au comptoir, garde Bruno planté à l'entrée, porte ouverte, alarme désarmée : seul le bouton du vendeur prévient la police) ; fermée la nuit (pas de vendeur, Bruno fait sa ronde dans les deux pièces, porte d'entrée verrouillée, alarme branchée). Le changement ne se fait jamais quand Johnny est à l'intérieur.
- Jalon 5 : **de jour, la boutique est un lieu public** : on y entre en client, sans jauge de détection… sauf derrière le comptoir, dans l'arrière-boutique, ou sans déguisement une fois la mission lancée (le garde reconnaît Johnny). Le déguisement (lunettes rondes + moustache) s'accroche à la tête de n'importe quel style ; Tony le donne de jour, on l'enlève ou le remet à sa camionnette.
- Jalon 5 : **flagrant délit** : découper une vitrine, forcer la porte ou vider le coffre sous les yeux de quelqu'un (garde, vendeur, caméra allumée) déclenche l'alarme tout de suite. Boutique fermée, les capteurs sonnent même sans témoin si les fils n'ont pas été coupés. Un garde qui « surprend » Johnny pendant un mini-jeu ou une action le fait tout lâcher.
- Jalon 5 : **roue de Tony** : 4 ordres avec un temps de préparation et de recharge : couper les caméras (30 s), diversion (de jour, Tony fait le clown devant la vitrine et tout le monde regarde dehors ; de nuit, un bruit à l'autre bout), ouvrir la porte de service (seulement si l'alarme est coupée et Johnny devant), repérage (gardes visibles à travers les murs 20 s). Au clavier : Tab puis ↑ → ↓ ← (ou ZQSD) ; à la manette, chaque bouton de la croix donne directement son ordre.
- Jalon 5 (remplacé au jalon 6) : **police simplifiée** : une alarme pendant la mission prévient le commissariat ; 45 s plus tard, le quartier est bouclé dans un rayon de 80 m. Johnny encore dedans = arrêté. Être pris par un garde avec du butin, ou après l'alarme, fait aussi échouer la mission : retour à la camionnette, tout est remis en place.
- Jalon 5 : **la une dépend de l'approche** : « Le fantôme de Diamond Row » (discrète), « Volé en plein jour ! » (déguisée), « Coup de force à Diamond Row » (alarme déclenchée). Le coup réussi est sauvegardé ; Tony propose ensuite de le rejouer, et Harlow fait les cent pas devant la boutique.
- Jalon 5 : les données de la mission (plan, butin, gardes, répliques, réglages des ordres) sont toutes dans `src/data/jewelry.ts` (devenu `src/missions/bijouterie.ts` au jalon 8) : c'est l'ébauche du format générique des missions du jalon 8.
- Jalon 6 : **la police simplifiée du jalon 5 est remplacée** par un vrai niveau de recherche. Chaque délit ajoute de la « chaleur » (percuter une voiture 0,4, renverser un piéton ou un agent, voler une voiture devant un témoin, voler une voiture de police, alarme) ; le nombre d'étoiles est sa partie entière, de 1 à 5. Seuls les délits vus par un témoin (patrouille, agent, garde, alarme) comptent.
- Jalon 6 : **effectifs** : 2 patrouilles roulent dans le trafic en permanence ; en poursuite, 1 voiture par étoile (renforts qui arrivent hors champ, sirène d'abord). À pied, les agents descendent quand Johnny est à moins de 16 m et courent un peu moins vite que lui en sprint. En voiture, la police le rattrape, le serre et le percute s'il roule vite.
- Jalon 6 : **arrestation** : un agent qui tient Johnny 1,1 s, ou la voiture de Johnny coincée presque à l'arrêt 2,6 s près d'une voiture de police. Une jauge rouge s'affiche. Pas de « game over » : fondu, Johnny est relâché devant le commissariat « faute de preuves », chaleur remise à zéro. Pendant la bijouterie, une arrestation fait échouer la mission comme avant.
- Jalon 6 : **semer la police** : sortir de leur vue (portée réduite la nuit, murs qui cachent), puis rester caché 8 s + 3 s par étoile. Hors de la zone de recherche (cercle rouge sur la carte, centré sur la dernière position connue), deux fois plus vite. Les étoiles clignotent quand la police a perdu Johnny de vue. La planque refuse le butin tant qu'on est recherché.
- Jalon 6 : **Harlow à partir de 3 étoiles** : il remplace une des voitures, a sa propre silhouette (trench, chapeau) et commente la poursuite au mégaphone : bulle de texte au-dessus de lui (ou au bord de l'écran s'il est hors champ) et « bla-bla » synthétisé qui faiblit avec la distance.
- Jalon 6 : **voitures de police volables** : « Voler la voiture de police 🚓 » donne directement 2 étoiles. L'agent qui en sort continue la poursuite à pied. Les agents renversés font un vol plané et restent étourdis (étoiles de vertige) ; ils ne se font jamais renverser par le trafic ni par leurs collègues.
- Jalon 6 : tous les réglages (effectifs, vitesses, portées, délais, chaleur par délit) et les répliques sont dans `src/data/police.ts`.
- Jalon 7 : **la planque est l'arrière-salle du Moonlight Jazz** : on entre par la porte du club (comme dans la bijouterie, le rez-de-chaussée du bâtiment est vide et l'intérieur construit à part), on traverse la salle (scène avec un trio qui joue en rythme, plus lent la nuit, bar, tables), et la porte « PRIVÉ » au bout du bar s'ouvre toute seule devant Johnny. Pas de chargement : c'est la même ville.
- Jalon 7 : **tout est utilisable dans la planque** (E / □) : tableau des plans, garde-robe (le carrousel des styles), canapé (sieste jusqu'à 8 h ou 21 h : le soupçon baisse), table du magot (la pile de billets grossit avec l'argent, le Cœur de Sunset sous cloche après le premier coup), radio de la police (rumeurs sur Harlow). Le mur d'armes, l'atelier de Tony et le garage viendront avec les armes, l'équipe et les voitures améliorables.
- Jalon 7 : **le tableau des plans** (navigable à la manette, au clavier et à la souris) : les 5 coups du plan de développement, verrouillés par la réputation (seule la bijouterie est jouable pour l'instant) ; le plan de la cible avec ce qui a été photographié, punaisé ; l'approche prévue (si on la respecte, réputation × 1,5) ; le matériel pour le prochain coup seulement (stéthoscope pro : le coffre « chauffe » de plus loin et une erreur ne remet plus à zéro ; schéma du boîtier : les bons fils sont repérés ; brouilleur : Tony recharge deux fois plus vite ; plaques maquillées : on sème la police deux fois plus vite), revendu au même prix tant qu'il n'a pas servi ; « faire disparaître les indices » (−30 % de soupçon, payant) ; améliorations de la planque (juke-box, billard, néon « ACE ») qui apparaissent pour de vrai.
- Jalon 7 : **économie** : 1 500 $ au départ ; Tony prend 25 % ; un coup déjà fait rapporte 60 % (le receleur connaît la marchandise) et moins de réputation, sauf avec une approche nouvelle. Réputation : 60 pour un premier coup + 30 / 20 / 5 selon l'approche (discrète / déguisée / en force). Six titres, d'« Inconnu au bataillon » à « Légende de Sunset City ».
- Jalon 7 : **soupçon de Harlow** (0 à 100 %, jauge sous l'argent) : alarme +25, +6 par étoile atteinte, coup de jour +10, vu par une caméra +8, arrêté +15, pris par un garde +10, voiture de police volée +3. Il baisse de 12 % par jour de jeu (et de 4 de plus par sieste), ou en payant. À 30 % : une patrouille de plus en ville. À 60 % : Harlow arrive dès 2 étoiles, ne quitte plus le trottoir d'en face du club (il ne rôde plus devant la bijouterie) et le soupçon ne baisse plus tout seul.
- Jalon 7 : **après le coup** : la une du journal (titre différent si on rejoue, date du jour de jeu, citation de Harlow selon son soupçon), puis le bilan (butin, part de Tony, réputation, nouveau titre, plan respecté ou non, indices laissés). Johnny se retrouve devant le tableau.
- Jalon 7 : **sauvegarde unique et automatique** (localStorage) : argent, réputation, soupçon, coups réussis, coupures de presse, matériel, améliorations, plan, jour et heure. La sauvegarde du jalon 5 est reprise. Menu pause : ligne « Partie » (argent et titre) et « Nouvelle partie » (deux appuis pour confirmer). Si le navigateur refuse le stockage, le jeu le dit sur le tableau et continue.
- Jalon 7 : dans les petites pièces, quand un mur plaque la caméra contre Johnny, il est caché (comme en vue subjective) pour qu'on voie la pièce.
- Jalon 7 : tous les chiffres (prix, réputation, titres, soupçon) et les répliques sont dans `src/data/progress.ts` ; le plan du club et de la planque dans `src/data/hideout.ts`.
- Jalon 8 : **une mission = un fichier de données** dans `src/missions/` + une ligne dans `index.ts`. Le moteur `Heist` ne connaît plus la bijouterie : butin (`safe`, `showcase`, `pedestal`, `grab`, une seule cible), coque (porte de service, cloison, sols, couleurs, plafonniers), alarme, zone de discrétion, décor (catalogue de 12 meubles), Tony, Harlow, diversion, répliques (valeurs par défaut dans `heists/lines.ts`), unes du journal. Le hook facultatif `buildInterior` garde un intérieur sur mesure : la bijouterie s'en sert pour son décor.
- Jalon 8 : **la cible se choisit au tableau des plans** : Tony déplace sa camionnette devant elle (sauvegardé). Harlow rôde devant le lieu du **dernier** coup réussi. Les 4 gros coups du game design restent des fiches « bientôt » ; une mission qui reprend leur `id` remplace la fiche.
- Jalon 9 : **le Strip est à l'est du centre-ville**, sur deux colonnes de pâtés ajoutées (x de 130 à 280). Le plan n'est plus centré : `LAYOUT.ring` / `LAYOUT.bound` décrivent les bords, et rues, trafic, police, piétons et carte en découlent tout seuls. Le boulevard du Strip est la rue x = 205, bordée de casinos et d'hôtels qui lui font face ; l'ancien boulevard est (x = 123) est devenu une rue ordinaire entre les deux quartiers.
- Jalon 9 : noms **inventés** pour tous les établissements (Lucky Comet, Golden Cactus, Hôtel Saturne, Ace of Clubs, Royal Flamingo, Sunset Palms), aucun vrai casino. Les casinos ne se visitent pas encore : leur intérieur viendra avec les activités (jeux) et le grand final (salle de comptage).
- Jalon 9 : le Moonlight Jazz (la planque) reste au centre-ville, où il a été construit au jalon 7, et non sur le Strip comme le prévoyait la section 3. Le déplacer obligerait à refaire la planque et les sauvegardes, pour peu de gain.
- Jalon 10 : **le casino est la première activité**, au Royal Flamingo, et pas un nouveau bâtiment : son rez-de-chaussée devient visitable (`interior: 6.4`), la baie vitrée de la marquise devient une vraie vitre avec une porte ouverte au milieu. Derrière le mur du fond (x 238 → 246) reste la place de la **salle de comptage**, cible du grand final.
- Jalon 10 : les jeux sont honnêtes mais la maison gagne : machine à sous réglée pour rendre ~91 % des mises (un tirage gagnant sur cinq), roulette européenne à un seul zéro (2,7 % pour la maison). Le casino sert à dépenser (ou doubler) le butin, il ne doit pas remplacer les casses. Pas de jeu avec la police aux trousses.
- Jalon 10 : symboles des machines dessinés en SVG (pas d'emoji, dont le rendu change d'un système à l'autre) ; les mêmes servent aux écrans des machines dans la salle.
- Jalon 11 : **l'ordre des casses est respecté** : la salle de comptage du casino reste le grand final ; le prochain casse est la villa d'un millionnaire, d'où ce quartier construit d'abord. Le pâté du milieu est le **domaine Montclair** (Victor Montclair, collectionneur d'art inventé), fermé pour l'instant : son intérieur et sa mission arrivent au jalon 12.
- Jalon 11 : Palm Heights est une **colonne de pâtés à l'ouest** (x -198 → -130), sur le même quadrillage que le reste : rues, trafic, police, piétons et carte suivent sans code spécial. Chaque pâté est coupé en deux grandes parcelles dos à dos (30 × 36 m), tournées vers leur rue ; les villas sont construites par le code (`src/world/Villas.ts`) à partir de quelques données (`src/data/heights.ts`), avec une graine fixe.
- Jalon 11 : les pâtés de Palm Heights sont ajoutés **en dernier** dans le plan, pour que les tirages au hasard du centre-ville et du Strip ne changent pas : les immeubles générés dans les pâtés restent les mêmes qu'avant (seule la rangée de façades tout à l'est du Strip a été retirée au sort).
- Jalon 12 : **la villa est le casse n° 2 de l'ordre fixé** (après la bijouterie ; le disquaire du jalon 8 reste un petit coup d'exemple). On n'entre pas par le portail blindé : la faille est la **grille des jardiniers** au sud, fermée par un vieux cadenas, puis l'allée de service jusqu'à la cuisine. Seul le rez-de-chaussée de la demeure est creux ; l'étage reste plein.
- Jalon 12 : **l'intérieur est enfilé** : les quatre portes intérieures sont alignées (x = -166), pour que les gardes passent de pièce en pièce par des « portails » simples. La galerie est rouge bordeaux, le salon bleu canard, le bureau vert anglais : on sait où l'on est d'un coup d'œil.
- Jalon 12 : **un tableau se découpe** (2,6 s en maintenant E) : la toile disparaît, le cadre doré reste au mur. Les toiles (portrait, marine, ancêtre, abstrait, palmiers) sont dessinées dans un `<canvas>` ; les peintres et les œuvres sont inventés.
- Jalon 13 : **le fourgon est le casse n° 3 de l'ordre fixé**. Pas de bâtiment : c'est le seul coup qui se fait **de jour** (sa tournée va de 8 h à 20 h ; la nuit il dort au garage de la banque, et Tony conseille une sieste). Le fourgon ne suit pas le trafic : il roule sur sa propre boucle autour du pâté central (voie de droite, virages arrondis) et le trafic le respecte comme un obstacle mobile.
- Jalon 13 : **deux façons, deux risques** : à l'arrêt de l'Hôtel Coral, la zone devient privée 50 s (sans panneau « PRIVÉ ») ; crocheter (4 s) sous les yeux d'un convoyeur est un flagrant délit. En force, le premier choc prévient la police (2 étoiles d'office : les zones ont maintenant un niveau d'étoiles) ; chaque choc retire `force × 4` points de blindage sur 100. Si les convoyeurs remontent avant que le fourgon soit vidé, ils referment l'arrière : on le retrouve au tour suivant.
- Jalon 13 : hors mission, le fourgon tourne quand même en ville, et ses arrêts restent publics (les convoyeurs ne descendent que pendant le coup).
- Jalon 14 : **le port est construit avant son casse**, comme Palm Heights avant la villa : le quartier au jalon 14, la mission de l'entrepôt Moretti au jalon 17 (les jalons 15 et 16 ont ouvert les boutiques puis le QG, à la demande). L'entrepôt n° 7 était alors un volume plein (il est creusé au jalon 17).
- Jalon 14 : **la mer ne se traverse pas** : le bord des quais est fermé par un mur invisible (on s'arrête au pied des bittes d'amarrage, sans chute possible). Le port est la seule partie de la ville au-delà du boulevard ; partout ailleurs, la côte est à z = 118, derrière la bande de façades.
- Jalon 14 : le quartier est une **zone et non une bande est-ouest** : `DISTRICTS` accepte désormais des bornes en z, et le port passe avant le centre-ville (le premier quartier de la liste qui contient Johnny l'emporte).
- Jalon 14 : tout ce qui ne bouge pas passe par le `StaticBatcher` (un seul matériau par maillage) ; conteneurs du quai et du cargo : un seul `InstancedMesh` (environ 80 boîtes). Ce qui bouge (grues, cargo, bateaux, chariot, mouettes, faisceau du phare, eau) est animé sans physique.
- Jalon 15 : **quels bâtiments s'ouvrent** : ceux qui ont une vraie enseigne et un commerce ou un hall public. Restent fermés la banque (casse n° 5), le commissariat, les tours de bureaux sans vitrine, les casinos et hôtels du Strip (hors Royal Flamingo) ; Diamond Row et Hi-Fi Records gardent leur intérieur de mission.
- Jalon 15 : **horaires** : diner, hôtel et motel ouverts jour et nuit ; les autres de 6–9 h à 19–24 h selon le commerce (`src/data/shops.ts`). Quand une boutique ferme avec Johnny dedans, la porte reste ouverte pour qu'il sorte : on n'enferme jamais le joueur.
- Jalon 15 : **coût d'affichage** : chaque boutique est faite de deux lots fusionnés, la coque (murs, sol, plafond, porte : toujours dessinée, elle cache le vide derrière les vitrines) et le mobilier, dessiné seulement à moins de 40 m. Les 14 boutiques ajoutent environ 150 appels de dessin, contre 900 avec tout affiché.
- Jalon 15 : pas d'achat ni de vol dans les boutiques pour l'instant : ce sont des lieux de balade et de repérage. Le diner a une bande chromée découpée autour de la salle (la plaque pleine d'avant aurait traversé la salle).
- Jalon 16 : **« quartier général » = la planque agrandie**, pas un nouveau lieu ailleurs en ville : le QG est sous la tour voisine du club (même pâté), on y passe à pied par une porte de la planque, et on y entre en voiture par la rue. Garage + atelier de Tony, comme prévu à la section des activités (« garage de Tony »). Le mur d'armes est remplacé par le tableau des gadgets (le jeu n'a pas d'armes pour l'instant).
- Jalon 16 : **la porte basculante s'ouvre seule** (rayon de 7 m autour du trottoir devant elle) plutôt qu'avec une touche : en voiture, E fait déjà descendre. Elle reste levée tant qu'une voiture est sous le linteau.
- Jalon 16 : **remise à neuf à pied** : on gare la voiture, on descend, on va au pistolet à peinture (E). Une voiture volée y passe aussi (teinte au hasard). Perdre la police n'est possible que si aucun agent ne voit Johnny : sinon Tony refuse.
- Jalon 16 : **gadgets permanents** : achetés une fois chez Tony (dans l'ordre du prix), ils sont gardés dans la sauvegarde avec les améliorations de la planque (`upgrades`). Ils ne passent pas par le tableau des plans, qui reste pour le matériel d'un coup.
- Jalon 16 : **le sprint remplace l'ancienne course** sur la même touche : 10,5 m/s avec du souffle, 7,2 m/s à bout de souffle, marche à 3,8 m/s. Les réglages des mouvements sont groupés en haut de `src/player/PlayerController.ts` (`MOVE`).
- Jalon 17 : **un hangar creux plutôt qu'un nouveau bâtiment** : `data/port.ts` donne au n° 7 un champ `hollow` (porte de service, sol) ; `Port.ts` pose alors quatre murs de tôle fins au lieu du bloc plein, perce la porte côté quai et dégage le tas de caisses qui la gênait. Tout l'intérieur vient de la mission (`missions/entrepot.decor.ts`), comme pour la villa.
- Jalon 17 : **la cage est une étape du casse**, pas une simple porte : son cadenas se coupe comme la grille des jardiniers de la villa (interaction d'intérieur), et le grillage laisse voir la caisse depuis l'entrepôt (repérage à la photo possible). Le toit de la cage est grillagé lui aussi, pour que la caméra voie Johnny dedans.
- Jalon 17 : **des gardes de la famille, pas des vigiles** : la zone vaut 2 étoiles quand l'alarme part (les autres casses en valent 1). Les rondes passent par des points d'attente plutôt que par des « portes » de zone (`portals`), qui s'appliquent à toute la largeur du bâtiment : le bureau n'occupe qu'un coin.
- Jalon 17 : **la cible et la valise de montres sont faites sur mesure** dans l'intérieur (caisse ouverte avec ses lingots et ses fausses bouteilles empaillées, valise de cuir) ; le coffre passe par le mobilier partagé.
- Jalon 18 : **le bâtiment `bank` existait déjà** (colonnade, fronton) : il reçoit `interior: 4.8` comme Diamond Row, et tout le rez-de-chaussée vient de la mission (`missions/banque.decor.ts`) : quatre murs, sols, plafond, cloisons. La façade sur rue reste fermée (grande porte verrouillée) : on n'entre que par la ruelle.
- Jalon 18 : **les lasers sont une étape, pas un piège caché** : ils sont bien visibles (rayons rouges, lueur au sol), barrent l'accès à la porte ronde, et leur boîtier est ailleurs (le bureau du directeur) : il faut traverser la banque, donc croiser les rondes. Les gardiens ne les déclenchent pas.
- Jalon 18 : **deux façons d'ouvrir la chambre forte** : la combinaison (une fouille de plus, silencieuse) ou la perceuse (plus courte en trajet, mais 6 s de bruit qui attirent les deux gardiens à la porte du couloir, via `Stealth.distract`). Le choix entre discrétion et vitesse reste au joueur.
- Jalon 18 : **trois étoiles** pour la banque (2 pour l'entrepôt, 1 pour les boutiques) : la difficulté monte avec l'ordre des casses. La porte de service de la banque a été placée au droit du couloir (x 22,6), et le lampadaire de la ruelle déplacé avec elle.
- Jalon 19 : **le bateau plutôt que le train** pour le 6e casse : le port existait déjà (quai, eau, grues), il suffisait d'y amarrer un navire. Le train reste une idée pour plus tard.
- Jalon 19 : **la course contre la montre est douce** : on ne peut lancer le coup qu'avec au moins 1 h de marge, le compte à rebours est toujours visible, et rater le départ ne coûte que le matériel (aucun soupçon). Le cargo ne part jamais avec Johnny à bord : s'il traîne sur le pont après 5 h avec l'or, il peut encore descendre.
- Jalon 19 : **le navire est un vrai lieu** : coque et pont ont des collisions, la passerelle se monte à pied (marches de 22 cm), et un trou dans le mur invisible du quai la laisse passer ; quand le cargo est au large, un bouchon referme ce trou.
- Jalon 20 : **le casino garde sa salle de jeu publique** : on ne passe pas par la porte « PRIVÉ » (gardée), on fait le tour par la rue de traverse. La salle de jeu s'arrête désormais au mur du fond (x 238) ; la mission construit les murs de la bande de service derrière.
- Jalon 20 : **le pupitre est l'étape clé** : il est dans la pièce du chef de la sécurité, qui regarde ses écrans 9 s d'affilée avant d'aller au café. Couper les caméras d'abord est facultatif mais conseillé (1 s), lever la grille prend 1,6 s. Lucky reste dans la salle de comptage (pas de passage pour les gardes par la grille).
- Jalon 11 : **pas de chute dans les piscines** : un garde-fou invisible à hauteur de genou en fait le tour. Les maisons ne se visitent pas (sauf, au jalon 12, la demeure Montclair).
- Jalon 9 : les milliers d'ampoules des marquises sont un seul `InstancedMesh` par couleur (`BulbChaser`) dont l'éclat défile en chenillard dans le shader : pas de lumière Three.js en plus, la nuit reste fluide.
- Jalon 8 : la 2e mission est volontairement courte : un bâtiment existant (`records`), toujours fermée (discrète ou en force), un garde, une caméra, quatre butins.
- Personnages : l'ancien modèle unique de Johnny (« Formes fortes » du jalon 1) est remplacé par les styles de la section 5 bis.
