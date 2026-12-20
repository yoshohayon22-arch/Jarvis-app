# Prompt maître · « DERNIER SIGNAL »

> Ce prompt rassemble en un seul texte tout ce qui a été demandé pour construire le jeu : le prompt principal, le prompt des missions, le document civilisation, le document acte 2, le document des personnages en métal, et toutes les décisions prises ensuite. Pour retrouver un jeu très proche, colle-le en entier au début d'une nouvelle session Claude Code avec un dépôt GitHub vide. Pour encore plus de précision, joins aussi les documents détaillés du dossier `docs/` (`prompt-principal.md`, `prompt-missions.md`, `prompt-civilisation.md`, `prompt-acte2-complet.md`, `prompt-personnages-metal.md`).

---

Tu vas construire avec moi **« Dernier Signal »**, un jeu 3D d'aventure et de gouvernance en français, jouable dans le navigateur. Je joue surtout **sur iPad, avec une manette**, et aussi sur Mac. Je m'appelle Yosh, je ne suis pas développeur : explique-moi simplement ce que tu fais, en français, et **arrête-toi à chaque étape** pour me montrer le résultat avant de continuer. Si un choix d'histoire ou de design n'est pas couvert ici, propose-moi 2 ou 3 options courtes au lieu de décider seul. Ne casse jamais ce qui fonctionne déjà. Ne mets jamais de clé d'API dans le code ni dans le dépôt.

Objectif n°1 : **le rendu le plus réaliste possible dans un navigateur**, sans descendre sous 30 images par seconde sur iPad.

## 1. Le jeu en bref

- **Héros** : **R-12**, petit robot de maintenance, dernier survivant de son équipage. Pas de combat dans l'acte 1, pas de mort punitive (il redémarre au dernier point de contrôle).
- **Acte 1 · Le signal** (environ 1 h) : R-12 se réveille dans la station orbitale **Halcyon**, explore l'épave du vaisseau **Asterion**, puis descend sur la planète.
- **Acte 2 · La fondation** (la majorité du jeu, sans fin) : sa capsule s'écrase dans une vallée. Il rencontre quatre peuples et devient celui qui les aide à décider ensemble. Le temps continue, il n'y a **aucune fin**.

## 2. L'équipage et la vérité

L'équipage, présent dans les journaux, les hologrammes, puis comme souvenirs dorés :
- **Ilse Varga**, commandante, calme et protectrice.
- **Tomás Reyes**, ingénieur drôle et bricoleur, il a construit R-12.
- **Naomi Achebe**, biologiste fascinée par la planète.
- **Kenji Mori**, pilote prudent, opposé à l'expédition.
- **Léa Fontaine**, médecin, voix la plus intime.
- **Samir Haddad**, communications, il a décodé le signal.

La vérité, révélée peu à peu : le signal vient d'une **balise** très ancienne laissée par une civilisation disparue. C'est un **héritage** qui cherche un successeur capable de faire vivre ensemble des êtres différents. Avant de disparaître, Tomás et Ilse ont transféré dans R-12 les souvenirs de chacun. La tempête de débris a été déclenchée quand l'ancien du premier équipage a voulu s'emparer des cristaux de la balise.

## 3. Première étape : l'atelier des robots

Une page « Atelier » : showroom 3D sombre, sol réfléchissant, lumière de studio, 4 robots d'environ 1 m qui tournent sur des socles, qu'on fait tourner au doigt ou au stick droit. Animations : attente, marche, saut, jetpack, apesanteur, scan.
- **A · Pixel** : orange et blanc, tête-écran avec grands yeux cyan.
- **B · Rouille** : même gabarit, vieux, rafistolé, peinture écaillée, antenne tordue, œil qui grésille. **← c'est le design choisi pour R-12.**
- **C · Halo** : blanc nacré épuré, une bande lumineuse en visage.
- **D · Orbe** : sphère qui roule et se déplie pour marcher.

## 4. Acte 1 · les missions

Chaque mission : objectif court à l'écran, marqueur en losange avec distance, énigme ou danger, morceau d'histoire, récompense, moment visuel fort, point de contrôle au début.

**Prologue** · 0. Démarrage : écran noir, diagnostic, l'œil s'allume ; les yeux de R-12 se reflètent sur une vitre.

**Zone 1 · Station Halcyon** (bleu glacé et cyan ; vapeur, étincelles, givre, coupures de courant)
1. Réveil : suivre les néons, la lampe frontale s'allume.
2. Courant coupé : rebrancher 3 câbles (arcs électriques), journal d'Ilse.
3. Quartiers de l'équipage : 6 cabines, journal de Léa, carnet et carte.
4. Baie d'observation : code lu sous la console à la lampe, hologramme de la fête, ouverture du volet sur la planète.
5. Le scanner : labo de Naomi, empreintes, journal de Naomi.
6. Serre morte : vapeur, conduits brûlants, une plante encore vivante.
7. Atelier de Tomás : sol effondré, traces au scanner, hologramme, **jetpack**.
8. La brèche : aspiration vers le vide, prises, cloison d'urgence.
9. Le hangar : 3 vannes, dispute Kenji/Ilse en hologramme, départ en navette.
- Secrets : journal caché de Samir, hologramme de l'anniversaire de Léa, photo de famille de Kenji.

**Zone 2 · Épave de l'Asterion** (rouge et ambre ; tempête de débris, alarmes, apesanteur)
10. L'amarrage · 11. Le pont brisé · 12. La gravité folle (gravité qui s'inverse) · 13. Les **bottes magnétiques** (sortie sur la coque, marcher sur les parois de la tour) · 14. Le réacteur (réaligner les anneaux, zones irradiées) · 15. Le poste de commandement · 16. Les capsules (pièces flottantes, s'abriter des vagues de débris) · 17. La descente (cinématique : flammes, secousses, nuages, forêt de nuit).
- Secrets : journal de l'ancien équipage, hologramme de Samir qui chante, casque de Kenji.

Musique d'ambiance générée en direct (Web Audio) dans l'acte 1 uniquement.

## 5. Acte 2 · la vallée

**Le lieu** : une vallée d'environ 320 m de côté, relief érodé, une rivière, une forêt lumineuse à l'ouest, des falaises à l'est, une plaine avec la **balise** (monolithe sombre et ruines anciennes), et la **capsule écrasée** de R-12 au centre, qui sert de **QG** (poste de commandement avec un **écran de gouverneur** holographique). Cycle jour et nuit (une journée = 10 min à vitesse ×1 ; pause, ×2, ×4), aurores la nuit, herbe dense, sons du monde. **Pas de musique dans l'acte 2.**

**Temps** : une saison = 4 jours, une année = 12 jours.

**Les Vaëls** parlent par la lumière de leurs gravures ; le scanner de R-12 traduit en sous-titres. Couleur = émotion : bleu calme, rouge colère, or joie, violet tristesse, blanc respect.

| Peuple | Chef | Territoire | Style du village |
|---|---|---|---|
| Clan des Racines | Ysalé | Forêt, à l'ouest | Huttes rondes de bois tressé, toits de feuilles, jardins lumineux, jeune arbre-lumière |
| Clan des Hauteurs | Korrun | Falaises, à l'est | Maisons de pierre, toits de planches, tour de guet, séchoirs à peaux |
| Clan des Eaux | Méva | Rivière, au sud-ouest | Maisons sur pilotis, toits en écailles, ponton, filets, barques |
| Nomades | Iloë | Plaine, au sud | Tentes, chariots, bannières, feu de camp |

**Les premiers jours (missions)**, avec un losange doré qui indique toujours l'objectif. R-12 reste jouable pendant les dialogues (seules les courtes scènes et les choix le retiennent).
1. **L'encerclement** : en sortant de la capsule en fin d'après-midi, R-12 est entouré par les trois chefs et des guerriers armés de lances, gravures rouges. Choix : se soumettre, parler, impressionner (Élan), fuir (Élan), frapper. Chaque choix change durablement la confiance de chaque clan.
2. **Les trois clans**, dans l'ordre qu'on veut :
   - Ysalé : soigner au scanner trois arbres-lumière brûlés par la chute ; elle offre un collier tressé.
   - Korrun : course jusqu'au rocher du guet (à gagner avec la course et l'Élan).
   - Méva : repêcher dans la rivière le filtre tombé de la capsule et le réinstaller.
3. **La caravane des Nomades** : Iloë révèle que quelque chose dort sous les ruines de la balise (les humains).
4. **Le souvenir d'Ilse** : en scannant le cristal de la balise, Ilse apparaît en statue d'or, laisse un message et disparaît en particules.
5. **Le premier conseil** devant le QG avec les quatre chefs (leurs paroles dépendent des choix).
6. **Les villages** sont établis deux jours plus tard : le vrai gouvernement commence. Chaque village a son chef et deux habitants qui vont et viennent.

**Deux départs possibles** depuis l'écran titre → « Gouverner » : **à l'arrivée** (encerclement), ou **directement au gouvernement** (jour 9, missions faites, villages établis, tous les lieux ouverts au voyage rapide).

**Déplacements de R-12** : marche, saut, jetpack ; **course** (environ 2,7 fois plus vite) ; **Élan**, un bond rapide (premier des six pouvoirs) ; **vol plané** quand le jetpack est vide ; **voyage rapide** dans le menu Pause vers les lieux découverts (l'heure avance pendant le trajet).

**La suite à construire** (référence : `prompt-acte2-complet.md`) :
- les six pouvoirs : Élan, Gravité, Égide, Ralenti, Assemblage, Frappe ;
- le vrai conseil (dilemmes, preuves, persuasion, crises minutées, rumeurs, conséquences différées) ;
- R-12 qui parle (voix enregistrée avec ElevenLabs, rendue robotique, qui s'humanise au fil des ères), sa personnalité, sa personnalisation au QG ;
- saisons, catastrophes (incendies, crues, épidémies, séismes), la meute ;
- les **Forgés** (robots que R-12 construit, conscience par étapes, droits) ;
- les **humains** du bunker sous la balise, et l'ancien **Aldric Moreau**, père du Dr Ilan Moreau, avec son secret et un éclat de cristal caché ;
- économie, bâtiments par ère, fêtes ; générations, familles mixtes, héritage de la balise ;
- les anciennes missions 18 à 24 (campement, grotte d'Ilse, entrée de la balise) deviennent des lieux à explorer.

## 6. Personnages en métal

Les humains, les Vaëls et les souvenirs de l'équipage sont rendus comme des **statues de métal vivantes**. C'est un style visuel : dans l'histoire, ce sont des êtres de chair, et personne ne le commente. R-12, les Forgés et la meute restent tels quels.
- **Humains : acier brossé** (reflets étirés, vraie anisotropie), nuances différentes par personne.
- **Vaëls : cuivre** avec **gravures lumineuses** qui s'allument selon l'émotion. Patines : Racines vert-de-gris, Hauteurs cuivre rouge sombre, Eaux cuivre poli bleuté sous vernis, Nomades **bronze sombre**.
- **Souvenirs de l'équipage : or lumineux**, apparition et disparition en particules.
- Familles mixtes : alliage acier et cuivre.
- Visages détaillés, yeux sculptés dans le métal, **expressions** en morph targets (neutre, sourire, colère, tristesse, peur, surprise, dégoût, réflexion) et formes de bouche pour la parole, clignements. Vêtements en métal sculpté avec de vrais plis, finition plus mate. Cheveux en fils de métal qui bougent un peu.
- Base des corps : **MakeHuman** (licence CC0) : maillage, squelette, poids, cibles d'âge, de sexe, de carrure ; expressions obtenues en déplaçant les os du visage. Un outil hors ligne (Python) fabrique les modèles.

**Atelier des personnages** (page à part), avec quatre onglets (Humains, Vaëls, Souvenirs, Meutes) et quatre éclairages (studio, jour dans la vallée, nuit bioluminescente, pluie) :
- Humains (homme, femme, enfant, ancien) en 3 propositions : 1 Acier brossé · 2 Acier forgé · 3 Acier poli.
- Vaëls, trois formes nouvelles, chacune montrée dans les 4 peuples : 1 **La Lyre** (très grande et fine, crête, longue queue) · 2 **Le Faune** (puissant, félin, grandes oreilles couchées) · 3 **L'Oracle** (crâne en dôme, quatre yeux, bras très longs).
- Souvenirs (Ilse, Tomás, Naomi, Kenji) : 1 Or massif · 2 Or filigrane · 3 Poussière d'or.
- Gros plan du visage avec les expressions et la parole, curseur d'âge de l'enfant à l'ancien, bouton « Rejouer l'apparition ».
- Dans la vallée, les Vaëls utilisent « Le Faune » en attendant mon choix.

## 7. Technique et rendu

- **Three.js** récent (r187), **Vite**, **TypeScript**, bibliothèque **postprocessing** : bloom, tone mapping AgX (ACES dans la vallée), occlusion ambiante N8AO, vignettage, grain léger, aberration chromatique légère, SMAA.
- Rendu physique partout (MeshStandard / MeshPhysical), environnements HDR en PMREM, ombres douces, brouillard de hauteur, cônes de lumière volumétriques, reflets planaires, particules.
- Textures et HDRI **Poly Haven** (CC0), en 1K sur iPad et 2K sur ordinateur. Architecture en kitbashing procédural dans le code. Fichier `CREDITS.md` avec chaque source.
- **Préréglages de qualité** : Économe, Équilibré, Haut, Ultra, et **Cinéma** (Mac et PC seulement : herbe plus dense et plus lointaine, ombres plus étendues, plus de particules, anticrénelage maximal). Détection automatique ; sur iPad, plafond de pixels et d'ombres, détection des plantages graphiques avec retour en Économe et message d'aide.
- Pages : `index.html` (titre et acte 1), `vallee.html` (acte 2), `atelier.html`, `especes.html` (atelier des personnages), `gouverneur.html` (prototype de gestion provisoire).
- Si le jeu est publié comme artefact Claude : ce service refuse les fichiers `.hdr` et binaires, donc range les HDRI en **PNG RGBE** décodés par la carte graphique, et les modèles en JSON avec données en base64.

## 8. Commandes

- **Manette** (priorité) : stick gauche déplacement, stick droit caméra, A saut et jetpack, B interagir et texte suivant, X scanner, Y lampe, RB/RT courir, LB/LT Élan, Start pause. **Tous les menus doivent se piloter entièrement à la manette** (focus visible, croix directionnelle, A valider, B retour), avec un indicateur d'état de la manette.
- **Tactile iPad** : joystick à gauche, glisser à droite pour la caméra, gros boutons (Saut, Interagir, Scan, Lampe, Courir, Élan), bouton pause.
- **Clavier et souris** : ZQSD/WASD, souris, Espace, E, F, L, Maj courir, Ctrl Élan, Échap.
- Icônes d'aide qui suivent le dernier mode utilisé. Caméra à la troisième personne qui évite les murs.

## 9. Son, sauvegardes, interface

- Acte 1 : musique générée en direct. Acte 2 : seulement les sons du monde (vent, nuit, forêt, rivière, épave). Bruitages spatialisés. Le son démarre au premier toucher (contrainte de Safari).
- Acte 1 : sauvegarde automatique à chaque point de contrôle. Acte 2 : **5 emplacements** plus une sauvegarde automatique régulière et à chaque grande étape, accessibles depuis la pause et le QG ; l'avancement de l'histoire est inclus.
- Options de l'acte 2 : taille des sous-titres, voix de R-12, pensées à voix haute.
- Interface sobre : heure et jour, objectif, losange d'objectif, sous-titres traduits avec le nom et la couleur de celui qui parle, notifications en haut à droite.

## 10. Façon de travailler

1. Mise en place (dépôt, Vite, Three.js, TypeScript) et un lien de test que j'ouvre sur iPad.
2. Atelier des robots → **stop, je choisis**.
3. Acte 1 zone par zone → stop après chaque zone.
4. Vallée et QG → stop.
5. Atelier des personnages → **stop, je choisis**.
6. Déplacements rapides et missions des premiers jours → stop.
7. Villages et départ direct au gouvernement → stop.
8. Puis la suite de l'acte 2, une étape à la fois.

À chaque étape : le lien pour tester, ce qui a été fait, ce qui reste, les problèmes. Teste toi-même avant de m'envoyer (y compris en simulant un iPad). Dis-moi honnêtement ce que tu n'as pas pu vérifier.
