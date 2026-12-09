# Sources des assets

Règle : uniquement des paquets npm connus et des assets sous licence libre (CC0 de préférence).
Chaque asset ajouté au projet doit être listé ici avec sa source et sa licence.

## Polices

| Asset | Source | Licence | Usage |
|---|---|---|---|
| Bungee (David Jonathan Ross) | npm `@fontsource/bungee` (Google Fonts) | SIL Open Font License 1.1 | Titres, logo, enseignes de la ville |
| Righteous (Astigmatic) | npm `@fontsource/righteous` (Google Fonts) | SIL Open Font License 1.1 | Textes de l'interface |

Les polices sont empaquetées par Vite : aucun appel réseau à Google pendant le jeu.

## Modèles 3D, textures, sons, musique

**Jalons 1 à 5 : aucun fichier externe.** Tout est généré par le code :

- Johnny, les bâtiments, les voitures vintage, les palmiers et le mobilier urbain sont construits à partir de formes géométriques Three.js (`src/characters/`, `src/world/`, `src/vehicles/`).
- Les textures (enseignes, stores rayés, tissu à rayures, dalles, asphalte, vitres) sont dessinées dans un `<canvas>` (`src/core/CanvasTextures.ts`, `src/world/SignAtlas.ts`).
- Les piétons sont faits de formes simples instanciées (`src/world/Pedestrians.ts`).
- **Musique et sons (jalon 2)** : synthétisés en direct par la Web Audio API (`src/core/Audio.ts`). Les deux morceaux (« Sunset Strut », swing de jour, et « Neon Blues », ballade de nuit) sont des compositions originales écrites pour le jeu sous forme de grilles d'accords et de motifs ; piano électrique, contrebasse, batterie aux balais et vibraphone sont des instruments synthétiques. Bruits de pas, oiseaux, grillons, klaxons lointains et bruit de ville sont aussi générés. Aucun enregistrement, aucun sample : pas de question de licence.
- **Sons des voitures (jalon 3)** : moteur, crissement de pneus, chocs, klaxons et portières sont eux aussi synthétisés (`src/core/Audio.ts`). Les voitures, leurs dégâts, la fumée et les faisceaux des phares sont faits en code (`src/vehicles/`). Aucun nouvel asset externe.

- **Fourgon blindé (jalon 13)** : le fourgon (caisse, cabine, roues jumelées, rivets, portes arrière, gyrophare, feux de détresse), la mallette, les sacs de billets, la fumée et l'éclair de la charge sont faits en code (`src/heists/Convoy.ts`) ; les inscriptions « BANK OF SUNSET CITY / TRANSPORT DE FONDS » et l'écusson sont dessinés dans un `<canvas>`. Banque, convoyeurs et société inventés. Sons : ceux déjà synthétisés (choc, bips, klaxon). Aucun nouvel asset externe, aucun nouveau paquet npm.
- **Le Port (jalon 14)** : la mer, le quai, la clôture, les hangars, les conteneurs, les grues, le cargo, les bateaux, le phare, le chariot élévateur et les mouettes sont faits en code (`src/world/Port.ts`, données dans `src/data/port.ts`). Textures dessinées dans un `<canvas>` : tôle ondulée, lames des portes roulantes, grillage, vaguelettes, bandes jaunes et noires, numéros des hangars, nom du cargo. Le cargo « Stella del Sud », la société « Moretti Import-Export » et « Docks Company » sont inventés. Aucun nouvel asset externe, aucun nouveau paquet npm.
- **Villa Montclair (jalon 12)** : intérieur de la demeure (cinq pièces, murs, portes, escalier, lustres, cheminée, piano, bibliothèque, cuisine, cordon de galerie, spots), grille des jardiniers et cadenas, œuf orné, cadres dorés, sont faits en code (`src/missions/villa.decor.ts`, `src/heists/Furnishing.ts`). Les toiles (« La Dame au flamant », marine, ancêtre, abstrait, palmiers) sont dessinées dans un `<canvas>`. Peintres, œuvres et collectionneur inventés. Aucun nouvel asset externe, aucun nouveau paquet npm.
- **Palm Heights (jalon 11)** : villas (trois styles), toits en croupe et à deux pans, arcades, portiques, haies, piscines, transats, parasols, cyprès, fontaine, mur et portail du domaine Montclair, panneaux « Palm Heights » sont faits en code (`src/world/Villas.ts`) ; pelouse rayée et reflets de l'eau dessinés dans un `<canvas>`. Noms inventés. Aucun nouvel asset externe, aucun nouveau paquet npm.
- **Boutiques ouvertes (jalon 15)** : les 14 intérieurs (comptoirs, tabourets, banquettes, juke-box, machine à espresso, vitrines à gâteaux, fauteuils de barbier, miroirs, mannequins, rouleaux de tissu, machines à laver, gondoles et articles, téléviseurs et postes de radio, casiers à clés, ascenseurs, bureaux et machines à écrire, machine à pop-corn, cordons de velours) et les commerçants sont faits en code (`src/shops/ShopInterior.ts`, plus le mobilier partagé de `src/heists/Furnishing.ts`) ; damier, parquet, panonceaux et affiches dessinés dans un `<canvas>`. Noms de commerces et de films inventés. Aucun nouvel asset externe, aucun nouveau paquet npm.
- **Casino (jalon 10)** : salle de jeu du Royal Flamingo (machines à sous, roulette, table de cartes, bar, caisse, roue de la fortune, lustres, piliers, clients et croupiers) faite en code (`src/casino/CasinoInterior.ts`) ; moquette, cylindre de la roulette, roue et écrans dessinés dans un `<canvas>`. Symboles des machines (cerise, citron, cloche, étoile, diamant, 7, flamant) dessinés à la main en SVG (`src/casino/symbols.ts`). Interface des jeux en HTML/CSS/SVG (`src/ui/CasinoGames.ts`). Sons : ceux déjà synthétisés (`src/core/Audio.ts`). Aucun nouvel asset externe, aucun nouveau paquet npm.
- **Le Strip (jalon 9)** : casinos, hôtels, marquises, ampoules en chenillard, tours illuminées, pylônes, figures du sommet (étoile, comète, cactus, flamant, trèfle, planète) et panneau « Bienvenue sur le Strip » sont faits en code (`src/world/StripBuildings.ts`) ; textes des enseignes dessinés dans un `<canvas>` avec les polices déjà présentes. Noms d'établissements inventés. Aucun nouvel asset externe, aucun nouveau paquet npm.
- **Missions (jalon 8)** : l'intérieur du disquaire (murs, cloison, parquet, étagères et bacs de disques, comptoir, enceintes, affiches, coffre, socle et cloche de verre) et le saxophone doré sont faits en code (`src/heists/StandardInterior.ts`, `src/heists/InteriorKit.ts`). Pochettes, parquet et affiches sont dessinés dans un `<canvas>`. Aucun nouvel asset externe, aucun nouveau paquet npm.
- **Planque (jalon 7)** : club du Moonlight Jazz (scène, rideau, trio de musiciens, bar et bouteilles, tables, lampes), planque (tableau en liège, bureau, garde-robe, ordinateur à bandes, canapé, magot, Cœur de Sunset sous cloche, carte de la ville), juke-box, billard et néon « ACE » sont faits en code (`src/hideout/`) ; tableau des coups, affiches et coupures de presse sont dessinés dans un `<canvas>`. Tableau des plans, badge d'argent et bilan en HTML/CSS/SVG (`src/ui/PlanBoard.ts`, `src/ui/ProgressHUD.ts`). Aucun nouvel asset externe, aucun nouveau paquet npm.
- **Police (jalon 6)** : voitures de police (peinture noir et blanc, étoile dorée, gyrophares et halos), agents, inspecteur Harlow, étoiles de vertige sont faits en code (`src/police/`). Sirène à deux tons qui varie avec la distance et « bla-bla » du mégaphone sont synthétisés (`src/core/Audio.ts`). HUD des étoiles et bulles en HTML/CSS. Aucun nouvel asset externe.
- **Bijouterie (jalon 5)** : intérieur de Diamond Row, vitrines, bijoux, coffre, camionnette « Russo TV », déguisement, boîtier d'alarme sont faits en code (`src/heists/`) ; damier, panneaux, logo de la maison et peinture de la camionnette sont dessinés dans un `<canvas>`. Les mini-jeux et la une du journal sont en HTML/SVG (`src/heists/Minigames.ts`, `src/ui/Newspaper.ts`). Pince coupante, déclics de la molette, coffre qui s'ouvre, verre découpé, bip radio, sirène de police et petite fanfare sont synthétisés (`src/core/Audio.ts`). Aucun nouvel asset externe.
- **Discrétion (jalon 4)** : gardes, caméras de surveillance, cônes de vision, bulles « ? » / « ! », panneaux « PRIVÉ » et bande au sol sont faits en code (`src/stealth/`, textures dessinées dans un `<canvas>`). « Hein ? », sifflet, alarme et déclencheur de l'appareil photo sont synthétisés (`src/core/Audio.ts`). Aucun nouvel asset externe.

Sources libres envisagées pour la suite (musique, sons, modèles plus détaillés) : Kenney (CC0), Quaternius (CC0), Poly Pizza (filtrer CC0), freesound.org (filtrer CC0).

## Maquettes des personnages

| Asset | Source | Licence | Usage |
|---|---|---|---|
| `references/personnages/` (SVG des 9 trios et des 10 styles de Johnny, aperçu PNG) | Fournies par l'auteur du projet | Propriété du projet | Références de design. Les SVG des 9 trios sont aussi copiés dans `src/characters/svg/` et chargés par le jeu : les 27 personnages des trios sont construits en 3D à partir d'eux (`src/characters/svgModel.ts`). Les 10 styles de Johnny sont modelés par le code, avec quelques tracés (visage, cravate) recopiés. |
