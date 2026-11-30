# Plan de travail · Acte 2 complet

> **Mise à jour** : l'étape 3 (atelier de designs) est remplacée, pour les humains, les Vaëls et les souvenirs, par le plan `docs/plan-personnages-metal.md`. Les meutes de l'atelier des espèces restent telles quelles.

Référence : `docs/prompt-acte2-complet.md` (il fait foi). Chaque étape se termine par un **arrêt pour validation** : lien du jeu, captures, ce qui est fait, ce qui reste, problèmes. À chaque étape, je revérifie l'acte 1, la vallée, le QG, les commandes (tactile, manette, clavier) et les réglages de qualité.

> Lien de test : tant que GitHub Pages n'est pas accessible (l'application Claude GitHub doit être installée sur le dépôt `dernier-signal`), je publie chaque version sur le lien d'artefact habituel.

## État actuel (ce qui existe et ne doit pas casser)

- **Acte 1** : station Halcyon et épave de l'Asterion (missions 0 à 17), musique adaptative, bruitages.
- **Vallée** : plaine de la balise et orée de la forêt, cycle jour et nuit, rivière, herbe, ciel, ambiances sonores.
- **QG** : capsule écrasée, poste de commandement, écran de gouverneur holographique.
- **Commandes** : manette dans tous les menus, tactile, clavier ; réglages de qualité adaptés à l'iPad.
- **Prototype de gestion** (vue du dessus, provisoire) : il sera retiré quand le conseil arrivera dans la vallée (étape 6).
- **Pas encore de pouvoirs** dans le jeu : R-12 a le saut, le jetpack, le scanner, la lampe et les bottes magnétiques (voir la question 1).

## Étapes

**Étape 2 · Fondations**
- Retirer les fins (le bilan « fin du prototype » devient un simple récapitulatif) ; le temps continue sans limite.
- Journée de **10 minutes** à ×1 (au lieu de 12), pause, ×2, ×4.
- **Musique retirée de la vallée** : seulement les sons du monde. L'acte 1 garde sa musique.
- **5 emplacements de sauvegarde** + sauvegarde automatique (régulière et à chaque grande décision), écran « Charger / Sauvegarder » au QG et dans la pause.
- Options : taille des sous-titres, voix de R-12, pensées à voix haute.

**Étape 3 · Atelier de designs (arrêt : tu choisis)**
- **4 propositions de Vaëls** et **3 propositions de meute**, présentées comme l'atelier des robots : socle tournant, lumière de studio, animations (repos, marche, course, émotions), motifs lumineux qui changent de couleur (calme, colère, joie, tristesse, respect).
- Pour chaque Vaël : variantes des trois clans (couleurs de motifs, parures, outils).

**Étape 4 · Les six pouvoirs dans la vallée** (selon ta réponse à la question 1)
- Élan, Gravité, Égide, Ralenti, Assemblage, Frappe : effets, sons, commandes (croix pour choisir, gâchette droite pour lancer, bouton « Pouvoir » sur iPad, touches 1 à 6).

**Étape 5 · Ouverture de l'acte 2 (arrêt)**
- R-12 sort de la capsule au crépuscule, encerclé par les trois clans ; cinq façons de s'en sortir (se soumettre, parler, impressionner, fuir, frapper), chacune avec des effets durables.
- Les chefs **Ysalé** (Racines), **Korrun** (Hauteurs) et **Méva** (Eaux) ; traduction du langage de lumière en sous-titres.
- Premiers jours guidés (confiance d'un clan, capsule habitable, eau et énergie, premier Forgé), puis liberté.

**Étape 6 · R-12 (arrêt)**
- **Voix robotique** qui s'humanise (voir la question 4), pensées à voix haute, **traits** de personnalité façonnés par les choix.
- **Personnalisation** au QG (couleurs, pièces, cadeaux), **dégâts visibles**, « hors service » et **réactivation dans la salle de recharge** (avec un coût en ressources et en temps).

**Étape 7 · Conseil et conséquences (arrêt)**
- Conseil interactif : exposé, débat, questions aux chefs, **preuves**, persuasion et promesses, décision, crises **minutées**.
- **5 premiers dilemmes** ; conséquences visibles, **rumeurs** qui circulent et se déforment, **événements différés**.
- Le prototype de gestion en vue du dessus est retiré.

**Étape 8 · Saisons, catastrophes, meute (arrêt)**
- Trois saisons qui transforment la vallée ; incendies, crues, épidémies, séismes jouables.
- Meute : chasse de nuit, migrations, nids, alliance possible ; défenses des villages.

**Étape 9 · Forgés (arrêt)** puis **Étape 10 · Humains (arrêt)**
- Forgés : atelier du QG, quatre types, conscience par étapes, droits, sécession possible.
- Humains : entrée du bunker dans les ruines, réveils par groupes, **l'ancien** et son secret semé d'indices, factions qui naissent selon tes choix.

**Étape 11 · Économie, bâtiments, fêtes (arrêt)**
- Échanges spontanés et accords, une trentaine de bâtiments qui évoluent par ère, fêtes et rituels.

**Étape 12 · Générations et héritage (arrêt)**
- Vieillissement, naissances, familles mixtes, arrivées et départs ; balise et fragments de l'héritage, ruines, grottes, épaves.

**Étape 13** · Équilibrage, performances sur iPad, finitions.

## Fait à la demande (hors ordre du plan)

- **Déplacements rapides de R-12 dans la vallée** : course (RB/RT, Maj, bouton « Courir »), **Élan** (LB/LT, Ctrl, bouton « Élan » : bond rapide, premier des six pouvoirs), vol plané (saut maintenu en l'air une fois la jauge vide), **voyage rapide** entre les lieux découverts (menu Pause).
- **Missions des premiers jours** (`src/valley/story.ts`, une partie de l'étape 5) : sortie de la capsule et encerclement par les trois clans (cinq réponses : se soumettre, parler, impressionner, fuir, frapper), puis dans l'ordre qu'on veut : Ysalé (soigner trois arbres-lumière au scanner), Korrun (course jusqu'au rocher du guet), Méva (repêcher le filtre de la capsule) ; ensuite la caravane des Nomades et leur guide **Iloë**, le souvenir doré d'Ilse au cristal de la balise, et le premier conseil devant le QG. Confiance par clan, sauvegarde automatique à chaque étape.
- **Départ direct au gouvernement** (écran titre → Gouverner) : jour 9, premiers jours terminés, **quatre villages établis** (`src/valley/villages.ts` : Racines, Hauteurs, Eaux, Nomades) avec leurs habitants. En jeu normal, les villages sont établis deux jours après le premier conseil.
- Les Vaëls de la vallée utilisent provisoirement la forme « Le Faune » de l'atelier des personnages, en attendant le choix.

## Décisions prises

- **Q1 · B** : les six pouvoirs d'abord dans la vallée (R-12 les a tous dès le début de l'acte 2) ; leur obtention dans l'acte 1 viendra plus tard.
- **Q2 · A** : les anciennes missions 18 à 24 deviennent des lieux à explorer dans l'acte 2 (campement, grotte d'Ilse, entrée de la balise).
- **Q3 · A** : l'ancien s'appelle **Aldric Moreau** ; il est le **père du Dr Ilan Moreau**, qui dort aussi dans le bunker.
- **Q4 · A** : voix de R-12 enregistrée avec ElevenLabs, rendue robotique dans le jeu ; l'effet diminue au fil des ères.
- **Q5 · B** : une saison = 4 jours, une année = 12 jours (2 h de jeu à ×1).

## Questions (posées avant les décisions ci-dessus)

**Q1 · Les pouvoirs.** Le document renvoie à `docs/prompt-pouvoirs-r12.md` et dit qu'ils sont obtenus dans l'acte 1, mais ce fichier n'existe pas et le jeu n'a encore aucun pouvoir.
- **A** · Tu m'envoies ce document, et je l'intègre (acte 1 compris).
- **B** · Je fais d'abord les six pouvoirs **dans la vallée** (R-12 les a tous dès le début de l'acte 2) ; leur obtention dans l'acte 1 viendra plus tard. *(recommandé pour avancer)*
- **C** · Je rédige moi-même une proposition de missions d'obtention dans l'acte 1, pour validation.

**Q2 · Les anciennes missions 18 à 24** (atterrissage, campement des survivants, brume, spores, pluie, dernier message d'Ilse, entrée de la balise).
- **A** · Elles deviennent des **lieux à explorer dans l'acte 2** (campement, grotte d'Ilse, entrée de la balise), découverts librement après l'encerclement. *(recommandé)*
- **B** · Elles forment un **court prologue guidé** avant l'encerclement.
- **C** · On les retire.

**Q3 · Le nom de l'ancien.** « Aldric Moreau » porte le même nom que le **Dr Ilan Moreau**, déjà choisi pour les Dérivants.
- **A** · Aldric est le **père d'Ilan**, qui dort aussi dans le bunker : le procès de l'ancien déchire une famille. *(recommandé)*
- **B** · On renomme l'ancien (par exemple **Aldric Varenne**).
- **C** · On renomme Ilan.

**Q4 · La voix de R-12.**
- **A** · **Répliques enregistrées** avec ElevenLabs (ton compte), puis traitées dans le jeu par la Web Audio API (grésillement, effet métallique) ; l'effet diminue au fil des ères pour que la voix s'humanise. Meilleur rendu sur iPad, mais seulement pour les répliques écrites à l'avance. *(recommandé)*
- **B** · **Synthèse vocale dans le navigateur** (moteur libre Piper, voix française) : toutes les phrases possibles, mais environ 60 Mo à télécharger et plus lent sur iPad.
- **C** · Voix du navigateur sans effet robotique (le plus simple, rendu moins bon).

**Q5 · L'échelle des générations** (journée de 10 minutes à ×1).
- **A** · Une saison = 8 jours, une année = 24 jours (4 h de jeu à ×1). Un enfant devient adulte en 3 ans. *(recommandé)*
- **B** · Plus rapide : une saison = 4 jours, une année = 12 jours (2 h). On voit les générations changer plus tôt.
- **C** · Plus lent et réaliste : une année = 48 jours.
