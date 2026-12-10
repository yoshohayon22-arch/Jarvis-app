# Sunset City 🌴

Jeu de braquage open world en 3D cartoon, jouable dans le navigateur. Johnny Ace, gentleman cambrioleur des années 60, dans une ville inspirée de Las Vegas et Miami.

- Game design complet : [`GAME_DESIGN.md`](GAME_DESIGN.md)
- Sources des assets : [`ASSETS.md`](ASSETS.md)
- Stack : TypeScript · Vite · Three.js · Rapier (physique)

## Lancer le jeu

Prérequis : Node.js 20 ou plus récent.

```bash
cd sunset-city
npm install
npm run dev
```

Puis ouvrir http://localhost:5173 dans Chrome, Safari ou Firefox.

Autres commandes : `npm run build` (version optimisée dans `dist/`), `npm run preview` (tester cette version), `npm run typecheck`.

## Commandes

Le jeu se joue entièrement au clavier-souris **ou** à la manette PS5 (DualSense, en USB ou Bluetooth). Les icônes à l'écran suivent le dernier périphérique touché.

| Action | Clavier-souris | Manette PS5 |
|---|---|---|
| Se déplacer | ZQSD (AZERTY) ou WASD (QWERTY) / flèches | Stick gauche (analogique : à moitié = marcher lentement) |
| Caméra | Souris (cliquer dans le jeu pour la capturer) · molette = zoom | Stick droit |
| Sprinter (jauge de souffle 💨 ; à bout de souffle, Johnny court seulement) | Maj (maintenue) | L3 (clic du stick gauche ; s'arrête quand on lâche le stick) |
| Sauter (garder la touche = plus haut) | Espace | ✕ |
| S'accroupir (discrétion) | C | ○ |
| Vue 1re / 3e personne | V | △ |
| Johnny ajuste son fedora | T | R3 |
| Menu pause et réglages | Échap ou P | Options |
| Afficher / masquer l'aide | H | Create |
| Images par seconde | F3 | — |
| Interagir (parler à Tony, crocheter, découper…) · monter / descendre de voiture | E (maintenir pour certaines actions) | □ (idem) |
| Plan de la ville (ouvrir / fermer) | M (ou Échap pour fermer) | Pavé tactile (ou ○ pour fermer) |
| Appareil photo (repérage) : viser · photographier | clic droit (maintenu) · clic gauche | L2 (maintenu) · R2 |
| Changer d'arme | 1 / 2 | L1 / R1 — *jalon 7* |
| Roue de commandes de Tony (pendant la mission) | Tab, puis ↑ → ↓ ← (ou ZQSD) | Croix directionnelle (un bouton = un ordre) |

**En voiture**

| Action | Clavier-souris | Manette PS5 |
|---|---|---|
| Accélérer | Z (AZERTY) / W (QWERTY) ou ↑ | R2 (analogique) |
| Freiner, puis reculer | S ou ↓ | L2 (analogique) |
| Tourner | Q / D (AZERTY) ou A / D (QWERTY) ou ← → | Stick gauche |
| Frein à main (dérapage) | Espace | ✕ |
| Klaxon | T | R3 |
| Caméra (se recentre toute seule) | Souris | Stick droit |
| Vue poursuite / vue capot | V | △ |
| Descendre | E | □ |

ZQSD et WASD marchent sans réglage : le jeu lit la *position* des touches, pas la lettre.

**Brancher la manette** : reliez la DualSense en USB (ou appairez-la en Bluetooth dans les réglages du Mac), puis appuyez sur un de ses boutons une fois la page ouverte : le navigateur ne la signale qu'à ce moment-là. Un badge « Manette PS5 » apparaît en haut à droite. Débrancher la manette en jeu met la partie en pause.

**Style des personnages** : au premier lancement, l'écran « Choisis ton style » propose les 19 styles (les 9 trios, puis les 10 styles de Johnny ; carrousel en 3D). Changer : ← → (ou Q / D), L1 / R1 ou stick gauche, ou les flèches à l'écran ; choisir : Entrée, ✕ ou le bouton. Le choix est gardé ; on peut le changer à tout moment dans le menu pause › **Apparence**.

**Menu pause** (navigable à la manette, au clavier ou à la souris) : apparence (style des personnages), heure du jour (± 1 h), vitesse du temps (arrêtée, lente 48 min, normale 16 min, rapide 4 min par journée), volume de la musique, volume des bruitages et de l'ambiance, vue 1re/3e personne, sensibilité de la caméra, inversion de l'axe vertical, zone morte des sticks, vibrations, mini-carte, aide à l'écran. Les réglages sont gardés dans le navigateur.

**Le son** démarre au premier clic ou à la première touche du clavier (règle des navigateurs). Si vous lancez la partie à la manette, un message vous le rappelle.

Les vibrations fonctionnent dans Chrome et Edge (pas encore dans Safari ni Firefox) : à l'atterrissage d'un grand saut pour l'instant, les chocs en voiture, puis pendant les tirs et les alarmes aux jalons suivants.

## Ce qui existe

### Personnages au choix

- Johnny est reconstruit en 3D d'après les maquettes de `references/personnages/`. Ses **10 styles** sont prêts : animation douce, low-poly, cubique, grosse tête, caricature, élancé (main dans la poche), renard (oreilles à travers le chapeau, queue touffue), ligne claire, minimaliste flottant et héroïque. Les styles avec contour ont un vrai trait d'encre autour de chaque volume. Les **9 trios** Johnny / Tony / Harlow (rétro géométrique, cartoon arrondi, arrondi élégant, BD ombré, néon, noir stylisé, formes fortes, figurine vinyle, rubber hose) sont construits en 3D directement à partir des SVG. Un trio habille toute l'équipe ; avec un style de Johnny seul, Tony et Harlow restent en « formes fortes » (voir `GAME_DESIGN.md`, section 5 bis).
- Tous les styles partagent le même squelette et les mêmes animations (marche, course, saut, accroupi, pose de référence, geste du chapeau, clignements) et la même capsule de collision.

### Jalon 2 — Ville vivante

- **Centre-ville agrandi** : 9 pâtés de maisons sur un quadrillage de rues, entourés d'une ceinture de façades (environ 175 bâtiments). Les lieux du jalon 1 sont au centre ; les autres boutiques, bureaux et immeubles Art déco sont placés par un générateur à graine fixe (même ville à chaque partie), avec ruelles, passages piétons, feux tricolores, lampadaires, palmiers et voitures garées.
- **Cycle jour/nuit** : aube rose, midi lumineux, coucher de soleil doré, nuit bleue avec étoiles et lune. Le soleil, la lune et les ombres tournent ; les couleurs du ciel, de la brume et des gratte-ciel lointains suivent l'heure.
- **Néons la nuit** : chaque enseigne a un tube de néon et un halo qui s'allume au crépuscule (avec un petit clignotement à l'allumage), les vitrines et les fenêtres s'éclairent (lampes chaudes, quelques télés bleues), les lampadaires projettent des flaques de lumière sur le trottoir.
- **Piétons** : 48 passants (costumes, robes, chapeaux) marchent sur les trottoirs, attendent avant de traverser, s'arrêtent devant les vitrines, se retournent sur Johnny et s'écartent s'il fonce sur eux. Moins nombreux la nuit.
- **Mini-carte** en bas à gauche (tourne avec la caméra, icônes des lieux importants, heure du jour) et **plan de la ville** en plein écran avec légende.
- **Musique d'ambiance jazz** : un swing au piano électrique, contrebasse et balais le jour, un blues lent au vibraphone la nuit, plus l'ambiance (oiseaux, grillons, klaxons lointains, bruits de pas selon le sol). La musique s'étouffe quand le jeu est en pause.

### Jalon 1 — Johnny dans la ville

- Un pâté de maisons du centre-ville coupé par une ruelle, entouré de 4 rues et des façades d'en face : Diamond Row (avec son diamant géant qui tourne), la banque à colonnes, Molly's Diner, le cinéma Royale (marquise à ampoules), l'Hôtel Coral, le commissariat du 1er district, la Sunset Gazette…
- Rendu cartoon : matériaux toon à 3 paliers, contours dessinés par un post-traitement (profondeur + normales), coucher de soleil avec ombres longues, brouillard chaud et silhouettes de gratte-ciel à l'horizon.
- Johnny : costume bleu nuit à rayures, chemise blanche, cravate fine, cheveux bruns en arrière, fedora à ruban (le premier modèle « Formes fortes » a depuis été remplacé par les styles au choix).
- Animations : démarche chaloupée (il se déhanche, une main dans la poche), course, saut, atterrissage, accroupi, geste du chapeau, et sa **pose de référence** quand il attend : jambes croisées, main dans la poche, l'autre au bord du fedora.
- Caméra au choix : 3e personne lissée (se rapproche quand un mur s'interpose) ou 1re personne, avec bascule à tout moment.
- Manette PS5 complète, branchement et débranchement à chaud, zone morte réglable, vibrations, menus navigables à la manette.

## Architecture

```
src/
  main.ts                 démarrage (polices, physique, ville, affiche-titre)
  core/                   moteur : boucle de jeu, rendu toon, physique, caméra, textures,
                          entrées (Input = actions de jeu, Gamepad = DualSense), réglages,
                          son (Audio = musique et ambiance synthétisées)
  world/                  ville : plan (CityPlan), bâtiments, fenêtres, enseignes (SignAtlas),
                          néons et lumières de nuit (NightLights), mobilier, ciel, éclairage,
                          heure du jour (TimeOfDay), piétons ; casinos et hôtels du Strip,
                          ampoules en chenillard, panneau d'accueil (StripBuildings) ; villas,
                          piscines et domaine Montclair de Palm Heights (Villas) ; mer, quai,
                          hangars, conteneurs, grues, cargo et phare du Port (Port)
  characters/             personnages : squelette commun (Rig), animations (Animator),
                          modèle interchangeable (CharacterModel), un fichier par style (styles/)
  player/                 Johnny : contrôleur de déplacement
  vehicles/               voitures : modèle vintage (VintageCarModel), conduite et dégâts
                          (Vehicle), trafic (Traffic), fumée et faisceaux des phares
                          (CarEffects), gestionnaire (Vehicles)
  stealth/                discrétion : gardes (Guard, GuardModel), caméras de surveillance
                          (SecurityCamera), cônes de vision (VisionCone), bulles « ? » / « ! »
                          (Indicators), chef d'orchestre (Stealth)
  police/                 police : gestionnaire et niveau de recherche (Police), agents à pied
                          (Officer), habillage des voitures de police (PoliceCarKit)
  hideout/                planque et progression : argent, réputation, soupçon (Progress), club et
                          arrière-salle en 3D (HideoutInterior), interactions, sieste, Harlow en
                          planque (Hideout)
  hq/                     QG (jalon 16) : garage secret et atelier de Tony en 3D (HQInterior), portes,
                          gadgets et remise à neuf (HQ) ; données dans data/hq.ts
  shops/                  boutiques ouvertes (jalon 15) : intérieurs à thème (ShopInterior),
                          portes, horaires et commerçants (Shops) ; données dans data/shops.ts
  casino/                 casino Royal Flamingo (jalon 10) : salle de jeu en 3D (CasinoInterior),
                          interactions (Casino), symboles des machines à sous en SVG (symbols)
  missions/               les casses, un fichier de données chacun (jalon 8) : format commenté
                          (types.ts), registre (index.ts), bijouterie, disquaire, villa, fourgon ; mode d'emploi
                          pour en ajouter un : src/missions/README.md
  heists/                 moteur des casses, sans aucune mission en dur (Heist), intérieur bâti
                          depuis les données (StandardInterior), butin et meubles partagés
                          (Furnishing), outils (InteriorKit),
                          répliques par défaut (lines), camionnette de Tony (TonyVan), fourgon
                          blindé qui roule (Convoy), mini-jeux
                          (Minigames), déguisement (Disguise)
  ui/                     interface HTML/CSS (chargement, affiche, HUD, menu pause, mini-carte,
                          choix du style, icônes PS, radio et roue de Tony (HeistHUD), une du journal,
                          tableau des plans (PlanBoard), argent et bilan (ProgressHUD),
                          machine à sous et roulette (CasinoGames))
  data/                   palette, réglages, plan du centre-ville, zones privées (stealth.ts),
                          police (police.ts : réglages et répliques), progression (progress.ts :
                          prix, titres, soupçon), plan du club (hideout.ts), Palm Heights
                          (heights.ts : styles des villas, domaine Montclair, voitures de luxe),
                          Port (port.ts : côte, hangars, conteneurs, grues, cargo, bateaux)
```

**Ajouter un casse** : un fichier de données dans `src/missions/` et une ligne dans `src/missions/index.ts`, sans toucher au moteur. Le pas-à-pas est dans [`src/missions/README.md`](src/missions/README.md). Le dossier `crew/` prévu par le game design sera créé au jalon de l'équipe.

**Modifier la ville** : le plan est décrit dans `src/data/downtown.ts`. Le quadrillage (`LAYOUT` : colonnes, rangées et bords de la ville), les quartiers (`DISTRICTS`), les bâtiments posés à la main (`BUILDINGS`, une ligne de données chacun : emprise, hauteur, couleurs, style, enseigne, store), les noms des boutiques générées (`SHOP_SIGNS`), leurs couleurs et les lieux affichés sur la carte (`LANDMARKS`). Changez un texte ou une couleur, et le jeu se recharge tout seul.

### Le casino Royal Flamingo : le grand final (jalon 20)

- **Casse n° 7**, débloqué à **600 de réputation** : au tableau des plans, choisissez « Le Casino Royal Flamingo ». Tony attend avec sa camionnette **sur la rue de traverse**, au sud du casino.
- **Entrer** : pas par la salle de jeu (la porte « PRIVÉ » est gardée). Faites le tour : la porte de service « PERSONNEL » est sur le flanc sud du casino. Coupez l'alarme (à droite de la porte), puis forcez la porte ou demandez à Tony.
- **Le vestiaire** : Bruno, un vigile, y fait les cent pas. Passez la porte « SÉCURITÉ ».
- **Le pupitre de la sécurité** (devant le mur d'écrans) : Max, le chef, le surveille et ne part qu'au café, dans le vestiaire. Maintenez **E** au pupitre pour **couper les caméras** de la salle de comptage, puis à nouveau pour **lever la grille**.
- **La salle de comptage** : les **chariots de la recette** au fond (300 000 $, la cible), les **jetons** et les **liasses** sur les tables. En bonus : le **coffre de la sécurité** (molette). Lucky, le comptable, tourne entre les tables. Si l'alarme part, c'est **3 étoiles**.
- **Modifier** : la mission est dans `src/missions/casino.ts`, le plan dans `src/data/comptage.ts`, l'intérieur dans `src/missions/casino.decor.ts`.

### Le bateau de l'or (jalon 19)

- **Casse n° 6**, débloqué à **450 de réputation** : au tableau des plans, choisissez « Le Bateau de l'or ». Le cargo *Silver Gull* est **à quai de 19 h à 5 h** (quai est du port) ; le reste du temps, il est en mer. Tony attend avec sa camionnette sur le quai, face au navire.
- **Contre la montre** : Tony ne lance le coup que s'il reste au moins 1 h avant le départ. L'objectif affiche le temps restant (en rouge clignotant sous 1 h). Si le cargo appareille avant que vous ayez l'or, le coup est **raté** : le matériel est perdu, mais Harlow ne soupçonne rien. Le cargo ne part jamais avec vous à bord.
- **Entrer** : montez la **passerelle**, coupez l'**alarme** du rouf (à côté de la porte de service), puis forcez la porte ou demandez à Tony.
- **La soute** est fermée à clé : la clé est dans la **cabine du capitaine**, qui dort (maintenir E à côté de sa table de nuit). Puis ouvrez la soute et prenez les **caisses d'or** (200 000 $, la cible). En bonus : le sac de pièces de la soute, le **coffre de la paie** dans la cabine (molette), le **chronomètre** du carré.
- **Les marins** : Rocco fait le tour du rouf sur le pont, Gus va et vient dans la coursive et le carré, Nelson surveille le pont avant. Pas de caméra, mais l'alarme vaut **3 étoiles**.
- **Modifier** : la mission est dans `src/missions/bateau.ts`, le plan et les horaires dans `src/data/bateau.ts`, le navire dans `src/missions/bateau.decor.ts`.

### La banque : « Les lingots de la réserve » (jalon 18)

- **Casse n° 5**, débloqué à **350 de réputation** : au tableau des plans, choisissez « La Banque de Sunset City ». Tony attend avec sa camionnette **sur l'avenue à l'est**, au débouché de la ruelle de Diamond Row. Le coup se fait de nuit.
- **Entrer** : par la ruelle, derrière la banque. Le boîtier d'alarme est à droite de la porte verte « LIVRAISONS ». Coupez les fils, puis forcez la porte (maintenir E) ou demandez à Tony de l'ouvrir. Attention à Lou et à la caméra de la ruelle.
- **Les lasers** : la porte de service donne sur le couloir de la chambre forte. Devant la porte ronde, un champ de **lasers rouges** : y entrer allumé déclenche l'alarme (**3 étoiles**). Le boîtier qui les commande est dans le **bureau du directeur** (porte « DIRECTION », mur du fond) : maintenez **E** devant lui, le voyant passe au vert.
- **La porte ronde**, deux façons : fouillez le **bureau du directeur** (maintenir E) pour trouver la **combinaison**, puis composez-la devant la porte (discret) ; ou **percez** la porte (6 secondes, sans la combinaison) : ça s'entend, les deux gardiens viennent voir à la porte du couloir.
- **Dans la chambre forte** : le chariot de **lingots** (150 000 $, la cible), les **coffrets des clients** (30 000 $), les **liasses** de l'étagère (22 000 $). En bonus dans le bureau : le petit **coffre du directeur** (molette).
- **Les gardes** : Walt (moustache) tourne dans le hall et derrière les guichets, Ernie fait la ronde des employés, du couloir et du bureau. Trois caméras : le hall, l'espace des employés, la porte ronde.
- **Modifier** : la mission est dans `src/missions/banque.ts`, le plan dans `src/data/banque.ts`, l'intérieur (lasers, porte ronde, butin) dans `src/missions/banque.decor.ts`.

### L'entrepôt des Moretti : « La cargaison des Moretti » (jalon 17)

- **Casse n° 4**, débloqué à **260 de réputation** : au tableau des plans, choisissez « L'Entrepôt du port ». Tony attend avec sa camionnette **sur le quai**, derrière l'entrepôt n° 7 (le hangar vert olive « MORETTI IMPORT-EXPORT »). Le coup se fait de nuit.
- **Entrer** : le boîtier d'alarme est sur la tôle côté quai, à droite de la porte de service grise. Coupez les fils (mini-jeu habituel), puis forcez la porte (maintenir E) ou demandez à Tony de l'ouvrir (roue).
- **Dedans** : la **cage grillagée** est au fond à gauche (coin nord-ouest). Maintenez **E** devant sa porte pour couper le cadenas, puis maintenez **E** devant la caisse **« OLIO D'OLIVA »** : ce sont les lingots (la cible). En bonus : le **coffre** du bureau vitré (coin nord-est, molette) et la **valise de montres** posée sur une caisse près de la table de jeu.
- **Les gardes** : Sal fait les cent pas dans l'allée du quai, Nico va et vient entre le bureau et la table de jeu, Vito surveille la cage. Deux caméras : au-dessus de la cage, et dans le coin sud-est. Cachez-vous derrière les rangées de caisses. Si l'alarme part, c'est **2 étoiles** d'un coup.
- **Sortir** : par la porte de service, puis au Moonlight comme d'habitude. Le lendemain, Harlow vous attend sur la route de service du port.
- **Modifier** : la mission (gardes, butin, répliques, une du journal) est dans `src/missions/entrepot.ts`, le plan dans `src/data/entrepot.ts`, l'intérieur dans `src/missions/entrepot.decor.ts`.

### Le QG et le sprint (jalon 16)

- **Le QG** est sous la tour vert menthe, juste au sud du Moonlight Jazz. À pied : dans la planque, une porte (cadre doré) s'ouvre dans le mur du fond, entre le canapé et le magot. En voiture : la porte basculante « LIVRAISONS », côté rue, se lève toute seule quand vous approchez (icône 🔧 sur la carte).
- **Le garage secret** : garez une voiture dans le cadre jaune, descendez (E), allez au pistolet à peinture (chariot rouge, au fond à droite) et appuyez sur **E** (□) : 500 $, plus une bosse, phares réparés, nouvelle couleur. Votre voiture change de teinte à chaque passage (six teintes, gardées dans la sauvegarde). Avec la police aux trousses, si aucun agent ne vous voit, elle perd votre trace.
- **L'atelier de Tony** : parlez à Tony (E / □) pour lui acheter ses gadgets, du moins cher au plus cher : **Talonnettes à ressort** (1 500 $, saut plus haut), **Semelles de crêpe** (2 000 $, les gardes n'entendent plus Johnny courir), **Souffle de saxophoniste** (3 000 $, sprint 60 % plus long). Le tableau « GADGETS » au mur les allume.
- **Le sprint** : Maj (L3) fait sprinter tant que la jauge 💨 (au-dessus de la mini-carte) n'est pas vide ; elle se recharge dès qu'on s'arrête de sprinter. Vide, elle devient rouge et Johnny court seulement.
- **Mouvements** : démarrages et arrêts plus nets, dérapage si on fait demi-tour en pleine course, saut plus haut en gardant Espace (✕) appuyé, chute plus franche, saut encore possible une fraction de seconde après le bord d'un trottoir, Johnny qui penche dans les virages et en sprint (il retient son chapeau), caméra qui s'élargit en sprint.
- **Modifier** : le plan, les prix, les teintes et les répliques de Tony sont dans `src/data/hq.ts`, les gadgets dans `src/data/progress.ts` (`GADGETS`), les réglages des mouvements en haut de `src/player/PlayerController.ts` (`MOVE`).

### Les boutiques ouvertes (jalon 15)

- **14 bâtiments à enseigne se visitent** : Molly's Diner, Café Napoli, Bakery, Barber, Sal's Tailor, Laundromat, Drugstore, Hardware & Tools, Shoes, TV & Radio, le hall de l'Hôtel Coral, l'accueil du Sunrise Motel, la rédaction de la Sunset Gazette et le hall du Cinéma Royale. Marchez vers la porte vitrée : elle s'ouvre toute seule.
- **Horaires** : le diner, l'hôtel et le motel sont ouverts jour et nuit ; les autres ferment le soir (la boulangerie de 6 h à 19 h, le cinéma de 12 h à minuit…). Fermé : la porte reste close, la salle est en veilleuse et l'invite donne l'heure d'ouverture. L'entrée affiche le nom et les horaires.
- **Le commerçant** est derrière son comptoir, il suit Johnny du regard ; approchez-vous et appuyez sur **E** (□) pour qu'il vous parle (une réplique différente à chaque fois).
- **Le panneau d'aide des touches** n'est plus affiché au milieu de l'écran : **H** ou le menu pause (« Aide à l'écran ») le rouvrent.
- **Modifier une boutique** : les horaires, les couleurs, le commerçant et ses répliques sont dans `src/data/shops.ts` ; l'aménagement de chaque thème est dans `src/shops/ShopInterior.ts`.

### Le Port (jalon 14)

- **4e quartier**, au sud du centre-ville : descendez la rue x = 41 (celle de l'est du pâté central) jusqu'au boulevard sud, puis passez l'arche bleue **« PORT DE SUNSET CITY »**. L'annonce « ⚓ Le Port » s'affiche. Un second portail, plus petit, s'ouvre dans l'axe de la rue x = -41.
- **La route de service** longe la clôture : quatre hangars (n° 3, 5, 7, 9). Le n° 7, vert olive, porte l'enseigne **« MORETTI IMPORT-EXPORT »** et ses deux berlines noires sont garées devant (volables) : c'est la cible du casse n° 4 (jalon 17, voir plus haut).
- **Le quai** : piles de conteneurs, deux grues-portiques qui déchargent le cargo **« Stella del Sud »**, chariot élévateur, bittes d'amarrage et pneus. On ne tombe pas à l'eau : le bord du quai arrête Johnny et les voitures.
- **La nuit** : fenêtres des hangars et du cargo allumées, grands mâts d'éclairage, feux rouges clignotants des grues, et le **phare** (à l'est, dans l'eau) fait tourner son faisceau.
- **La carte (M)** montre maintenant la mer, le terre-plein, les hangars et le cargo.

### Le fourgon blindé : « La paie des dockers » (jalon 13)

- **Casse n° 3**, débloqué à **180 de réputation** : au tableau des plans, choisissez « Le Fourgon blindé » (le plan montre sa tournée et ses deux arrêts). Tony attend à sa camionnette dans la rue à l'ouest du pâté central, au sud du Moonlight Jazz.
- **De jour seulement** : le fourgon vert et or de la Bank of Sunset City tourne autour du pâté central de **8 h à 20 h** (icône 🚚 sur la mini-carte). Il s'arrête 15 s devant la banque, puis **50 s devant l'Hôtel Coral**.
- **En douce** : devant l'hôtel, les convoyeurs Gus et Rico descendent. Placez-vous derrière le fourgon et **maintenez E 4 s** (« Crocheter la serrure ») sans qu'ils vous voient ; la diversion de Tony (Tab puis →) les attire plus loin. Puis maintenez E pour la mallette, puis pour chaque sac.
- **En force** : prenez une voiture et **percutez-le** (gros chocs). Au premier, il appelle la police (2 étoiles) et file sans s'arrêter ; le blindage s'affiche à chaque choc. À 0 %, il cale (fumée, warnings) : derrière lui, **maintenez E** pour poser la charge, éloignez-vous : 3 s de bips, boum, les portes s'ouvrent.
- **Butin** : la mallette de la paie (70 000 $) et trois sacs de billets (6 000 $ chacun). Retour au Moonlight Jazz : une du journal, bilan, puis Harlow devant l'hôtel.

### La villa Montclair : « La Dame au flamant » (jalon 12)

- **Casse n° 2**, débloqué à **100 de réputation** : au tableau des plans de la planque, choisissez « La Villa Montclair ». Tony gare sa camionnette au coin sud-ouest du domaine, à Palm Heights.
- **De nuit seulement**, en douce ou en force. Le portail est blindé : passez par la **grille des jardiniers**, dans le mur sud (maintenir E pour couper le cadenas), suivez l'allée de service jusqu'au **boîtier d'alarme** et à la **porte de la cuisine**.
- **Le rez-de-chaussée se visite** : cuisine, salon (cheminée, piano), hall (escalier, lustre), **galerie** (la Dame au flamant derrière son cordon, l'œuf sur son socle, une marine) et bureau (bibliothèque, coffre). Bruno fait l'enfilade des pièces, Marcel tourne entre la galerie et le hall ; deux caméras.
- **Butin** : « La Dame au flamant » d'Aurelio Monti (maintenir E pour découper la toile ; le cadre reste vide), l'œuf orné, la marine, les bijoux de Madame et les obligations du coffre.
- Retour au Moonlight Jazz : une du journal (« LA DAME S'EST ENVOLÉE »), bilan, puis Harlow fait les cent pas devant le domaine.

### Palm Heights, les beaux quartiers (jalon 11)

- **Un 3e quartier**, à l'ouest du centre-ville (au-delà de la rue x = -123, derrière le Moonlight Jazz) : en y entrant, l'annonce « 🌴 Palm Heights » s'affiche. Sur la carte (M), le quartier est vert.
- **Des villas** en trois styles : moderniste des années 60 (toit plat qui déborde, baies vitrées, mur de pierre), hacienda (tuiles, galerie à arcades, jarres) et néo-coloniale (deux étages, portique à colonnes, volets). Chacune a sa pelouse rayée, ses haies, ses piliers à lanternes, son allée, sa piscine derrière la maison (éclairée par le fond la nuit) et souvent une voiture de luxe dans l'allée, qu'on peut voler.
- **On entre dans les jardins** par le chemin ou l'allée (ouvertures dans la haie) ; on passe sous les arcades jusqu'à la porte. Les maisons ne se visitent pas.
- **Le domaine Montclair** occupe le pâté du milieu, face au centre-ville : mur d'enceinte, portail en fer forgé fermé, caméra, plaque « VILLA MONTCLAIR », fontaine, demeure à six colonnes, grande piscine et pavillon. C'est la cible du casse n° 2 (jalon 12).
- Au-delà du boulevard, d'autres villas ferment l'horizon. Le trafic passe à 24 voitures et les piétons à 72.

### Le Strip (jalon 9)

- **Un 2e quartier**, à l'est du centre-ville : la ville passe de 3 à 5 colonnes de pâtés. En franchissant la rue x = 123, une annonce « 🎰 Le Strip » s'affiche (et « 🏙️ Centre-ville » au retour).
- **Le boulevard des casinos** (x = 205, en rose sur la carte) : 4 casinos et 2 hôtels inventés (Lucky Comet, Golden Cactus, Hôtel Saturne, Ace of Clubs, Royal Flamingo, Sunset Palms). Chacun a une marquise cerclée d'ampoules qui défilent en chenillard, une entrée dorée et un tapis rouge, une tour illuminée en retrait, un pylône-enseigne au bord du trottoir et une figure animée au sommet (étoile, comète, cactus, flamant, trèfle, planète à anneau).
- **Deux panneaux « Bienvenue sur le Strip de Sunset City »**, aux deux bouts du boulevard.
- **Carte** : noms des quartiers en haut du plan (touche M), Royal Flamingo ♠ et Hôtel Saturne S signalés.
- Le trafic (20 voitures), les piétons (64), les places de parking, la police et la mini-carte couvrent toute la ville agrandie.
- Seul le Royal Flamingo se visite (jalon 10) ; les autres casinos et hôtels sont des décors.

### Le casino Royal Flamingo (jalon 10)

- **Entrer** : sur le boulevard du Strip, côté est (x = 216, z = 0), sous la marquise rose ; la porte est ouverte jour et nuit. Le badge d'argent s'affiche dans la salle.
- **La salle** : 20 machines à sous le long des murs, la roulette et la table de cartes au centre, le bar (au fond à gauche), la caisse grillagée (au fond), la roue de la fortune et la porte « Privé » de la salle de comptage, gardée par un vigile. Lustres, moquette à motifs, joueurs qui tirent le levier, croupiers.
- **Machine à sous « Flamant d'or »** (E devant n'importe quelle machine) : ← → la mise (10 à 500 $), E / Entrée / ✕ pour tirer, Échap / ○ pour partir. Trois flamants : ×250 ; trois 7 : ×100 ; deux cerises : ×2.
- **Roulette** (E près de la table) : ↑ ↓ le pari (rouge, noir, pair, impair, 1–18, 19–36, plein), ← → la mise (10 à 1 000 $) ou le numéro, E pour lancer la bille. Un plein rapporte 36 fois la mise.
- **Bar** : un cocktail à 15 $. **Caissière, table de cartes, porte « Privé »** : quelques mots (la salle de comptage sera le grand final).
- L'argent gagné ou perdu est celui de Johnny, sauvegardé. Pas de jeu avec la police aux trousses.

### Le Saxophone d'or et le système de missions (jalon 8)

- **2e coup : Hi-Fi Records**, le disquaire de la rangée nord, adossé à la ruelle de Diamond Row. Il se débloque à **40 de réputation**, donc après la bijouterie. Choisissez-le au tableau des plans : Tony va garer sa camionnette devant le disquaire (📻 sur la mini-carte).
- **Toujours fermé** : on vient de nuit, en douce ou en force (pas de déguisement). Le boîtier d'alarme et la porte de service sont dans la ruelle, derrière la boutique. Earl, le gardien de nuit, fait sa ronde entre la boutique et la réserve, et une caméra surveille le saxo.
- **Butin** : le Saxophone d'or de Sonny Dupree, sous cloche (maintenir E), et en bonus le petit coffre du patron, les pressages originaux et le bac des raretés.
- **Après le coup** : une du journal propre au disquaire (« LE SAXO S'EST ENVOLÉ » ou « CASSE CHEZ LE DISQUAIRE »), bilan, puis Harlow fait les cent pas devant le disquaire (et plus devant la bijouterie).
- **Tableau des plans** : cliquer un coup jouable en fait la cible de Tony. Le plan de la boutique est dessiné à partir des données de la mission, et seules les approches possibles sont proposées.

### La planque et la progression (jalon 7)

- **Le Moonlight Jazz** (🎷 sur la mini-carte, à l'ouest du centre) se visite : entrez par la porte, le trio joue sur scène. La porte **PRIVÉ** au bout du bar mène à la planque. Johnny y arrive aussi tout seul après un coup réussi.
- **Dans la planque** (E / □ près de chaque élément) : **tableau des plans**, **garde-robe** (changer de style), **canapé** (sieste jusqu'au matin ou au soir), **magot** (compter l'argent), **radio de la police** (rumeurs sur Harlow).
- **Le tableau des plans** (↑ ↓ ← → / croix, Entrée / ✕, Échap / ○, ou la souris) : choisir le coup (les autres se débloquent avec la réputation), voir le plan de la cible avec ce que vous avez photographié, fixer l'approche (respectée : réputation × 1,5), acheter du matériel pour le prochain coup, payer pour effacer des indices, acheter le juke-box, le billard et le néon.
- **Argent, titre et soupçon** : badge en bas à gauche (toujours affiché au club, quelques secondes ailleurs quand l'argent change). Tony prend 25 % du butin.
- **Harlow entre les coups** : la jauge 🕵️ monte avec les indices (alarme, étoiles, caméras, coup de jour, arrestation). À 30 % une patrouille de plus ; à 60 % il planque devant le club et arrive dès 2 étoiles. Elle redescend avec le temps, les siestes, ou en payant.
- **Après un coup** : une du journal, puis le bilan.
- **Sauvegarde automatique**. Menu pause : « Partie » (argent, titre) et « Nouvelle partie » (valider deux fois).

### La police (jalon 6)

- **Niveau de recherche** de 1 à 5 étoiles, en haut à droite. Un délit ne compte que si un témoin le voit : percuter une voiture ou un piéton devant une patrouille, voler une voiture sous leurs yeux, déclencher une alarme (1 étoile pour la ruelle, 2 pour la bijouterie), voler une voiture de police (2 étoiles d'office).
- **Patrouilles** : 2 voitures de police (noir et blanc, étoile dorée, gyrophares) roulent dans le trafic. En poursuite, une voiture par étoile ; les renforts arrivent hors champ, on entend la sirène avant de les voir. Points bleus et rouges sur la mini-carte.
- **À pied**, les agents descendent et courent après Johnny (le sprint le distance de peu). **En voiture**, ils le prennent en chasse, le serrent et le percutent.
- **Arrestation** : un agent qui l'attrape, ou la voiture de Johnny coincée à l'arrêt contre une voiture de police (jauge rouge). Johnny est relâché devant le commissariat. Pendant la bijouterie, la mission échoue.
- **Semer la police** : sortir de leur vue, puis rester caché (les étoiles clignotent, une jauge se remplit). Le cercle rouge de la carte est la zone de recherche : en dehors, ça va deux fois plus vite. La nuit, la police voit moins loin.
- **Harlow dès 3 étoiles** : l'inspecteur arrive dans sa propre voiture et parle au mégaphone (bulle de texte, « bla-bla » synthétisé).
- **Voler une voiture de police** : ouvrez la portière d'une voiture de police arrêtée (« Voler la voiture de police 🚓 »).

### La bijouterie (jalon 5)

- **Tony vous attend** devant sa camionnette « Russo TV », garée en face de Diamond Row (📻 sur la mini-carte). Parlez-lui (E / □) : il donne le plan à la radio (encadré en haut à gauche), et le déguisement s'il fait jour. Un panneau d'objectif (en haut à droite) suit le butin, et une ★ sur la carte montre où aller.
- **L'intérieur de Diamond Row** : boutique (damier, murs bordeaux, 3 petites vitrines, la vitrine principale avec la Rivière de Saphirs, comptoir et vendeur) et arrière-boutique (« Réservé au personnel » : étagères, bureau, coffre Mosler avec le Cœur de Sunset). On le voit à travers la vitrine.
- **Ouverte de 8 h à 20 h**, fermée la nuit (changez l'heure dans le menu pause pour choisir). Trois approches :
  - *Nuit, discrète* : ruelle → boîtier d'alarme (mini-jeu des fils : couper la LIGNE COMMISSARIAT puis la SIRÈNE) → Tony ouvre la porte de service → éviter Bruno et la caméra de la réserve → crocheter le coffre.
  - *Jour, déguisé* : on entre en client. Derrière le comptoir et dans la réserve, c'est interdit : diversion de Tony (tout le monde regarde dehors) et caméras coupées.
  - *En force* : forcer la porte, découper les vitrines sous leur nez… l'alarme part au commissariat : 2 étoiles, la police arrive (voir plus bas). Il faut la semer avant que Tony accepte le butin à la planque.
- **Mini-jeu du coffre** : tourner la molette (← → / souris / stick, Maj ou L1 pour aller lentement), écouter le « clac » et la jauge du stéthoscope, valider chaque chiffre (E / ✕). Une erreur remet la molette à zéro (sauf avec le stéthoscope pro, acheté au tableau des plans).
- **Vitrines** (bonus) : maintenir E près d'une vitrine pour découper le verre.
- **Fin** : apportez le Cœur de Sunset au Moonlight Jazz (la planque) → une du journal selon votre approche, bilan (argent, réputation, soupçon), puis l'inspecteur Harlow vient rôder devant la boutique. Tony propose de rejouer le coup.
- **Échec** (arrêté, ou pris par un garde avec le butin) : retour à la camionnette, tout est remis en place.

### Discrétion (jalon 4)

- **Zone privée** : la ruelle de Diamond Row (entre la bijouterie et la banque) est gardée. Panneaux « PRIVÉ », bande jaune et noire au sol, badge en haut de l'écran quand on y entre, hachures rouges sur la carte.
- **2 gardes en ronde** (Vince, moustachu, et Lou) : ils marchent, s'arrêtent, regardent autour d'eux, contournent les caisses. **3 caméras** au mur balaient la ruelle avec une LED qui clignote.
- **Cônes de vision** dessinés au sol, coupés par les murs et les caisses : jaune au calme, orange quand ils doutent, rouge en alerte. Ils n'apparaissent que près de la zone.
- **Indicateur de détection** : une bulle « ? » au-dessus de la tête se remplit ; pleine, elle devient « ! », l'alarme sonne et les gardes foncent. Badge d'état en haut de l'écran : *Personne ne te voit*, *Dans l'ombre*, *À découvert*, *On te regarde…*, *Repéré !*.
- **Se cacher** : s'accroupir (moins visible, plus silencieux), rester derrière les caisses et bennes, la nuit rester dans l'ombre loin des lampes murales. Courir près d'un garde le fait se retourner.
- **Attrapé** : fondu au noir, Johnny est raccompagné dehors, sans autre pénalité.
- **Appareil photo de repérage** : viseur, nom de la cible au centre, déclic et flash ; ce qui est marqué se voit à travers les murs et sur la mini-carte.
- **Sons synthétisés** : « hein ? » du garde, coup de sifflet, sonnerie d'alarme, déclencheur de l'appareil. Tony donne quelques conseils par radio la première fois.

### Voitures (jalon 3)

- **La voiture de Johnny** (bleu nuit, toit crème, bande moutarde) est garée devant la planque, à quelques pas du départ ; elle apparaît en 🚗 doré sur la mini-carte quand il n'est pas dedans.
- **Toutes les voitures se prennent** : les 39 voitures garées, et les 14 du trafic si elles roulent au pas (« Voler cette voiture » : le conducteur s'enfuit).
- **Conduite arcade** : accélération franche, dérapage au frein à main ou en accélérant à fond dans un virage, fumée blanche aux roues, compteur de vitesse, caméra de poursuite qui recule et élargit le champ avec la vitesse, vue capot.
- **Dégâts visibles, jamais punitifs** : tôle cabossée là où on a tapé, phares qui sautent, fumée sous le capot quand la voiture a beaucoup souffert. Les voitures du trafic percutées se cabossent aussi et leur conducteur reste sonné.
- **Trafic** : 14 voitures qui roulent à droite, tournent aux carrefours, attendent leur tour, freinent derrière un obstacle et klaxonnent si on leur barre la route. Phares allumés la nuit.
- **Sons synthétisés** : moteur avec passage des vitesses, crissement de pneus, chocs, klaxon deux tons, portières, klaxons du trafic placés gauche/droite.

### Choix techniques

- **Contours cartoon en post-traitement** plutôt qu'en « coque inversée » : ils marchent aussi sur les objets instanciés et les palmes, pour un coût fixe.
- **Décors fusionnés** (`StaticBatcher`, par matériau et par carré de 160 m pour que la caméra ignore les quartiers hors champ) et **instanciation** (fenêtres, palmiers, lampadaires, marquages, piétons).
- **Enseignes regroupées dans un atlas** (une grande texture pour toutes) et **lumières de nuit truquées** (halos, flaques de lumière au sol, fenêtres qui s'allument dans le shader) : aucune vraie lumière dynamique, donc la nuit ne coûte presque rien de plus que le jour.
- **Piétons sans IA lourde** : ils suivent un graphe de trottoirs et de passages piétons calculé à partir du plan ; chacun a un corps physique simple pour que Johnny les bouscule sans les traverser.
- **Personnages par styles interchangeables** : chaque style accroche ses formes aux pièces d'un squelette commun ; les détails plats (visage, cravate) sont recopiés des tracés SVG et projetés sur les volumes. Un masque dans le rendu retire le contour cartoon aux styles qui n'en ont pas.
- **Musique synthétisée** (Web Audio) plutôt que des fichiers : rien à télécharger, pas de licence, et le morceau change avec l'heure.
- **Physique à pas fixe** (60 Hz) avec interpolation à l'affichage : même comportement quel que soit l'écran (60 ou 120 Hz).
- **Entrées par « actions »** : le jeu demande `pressed('jump')`, jamais une touche. Ajouter ou changer une commande se fait dans `src/core/Input.ts` uniquement.
- **Manette lue par la Gamepad API** (correspondance « standard » de Chrome, Edge et Safari), zone morte radiale, course activée par L3.
- **Aucun fichier 3D externe** pour l'instant : tout est généré par le code, donc rien à télécharger et tout est dans la palette.
