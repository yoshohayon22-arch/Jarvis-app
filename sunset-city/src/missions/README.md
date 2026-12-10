# Ajouter une mission

Une mission tient dans **un fichier de données** de ce dossier, plus **une ligne** dans
`index.ts`. Le moteur (`src/heists/Heist.ts`) ne connaît aucune mission en particulier : il lit
le `MissionDef` et en déduit tout le reste.

- l'intérieur 3D : murs, portes, sols, lampes, butin, décor, collisions ;
- la zone de discrétion : gardes, caméras, veilleuses ;
- la fiche du tableau des plans, avec son plan et les approches possibles ;
- la camionnette de Tony, garée devant la cible choisie ;
- les répliques radio, les objectifs, la une du journal et le bilan ;
- la sauvegarde : réussites, cible choisie, plan et dernier coup pour Harlow.

Exemple complet et court : **`disquaire.ts`** (« Le Saxophone d'or »). Il ne contient aucune
ligne de code 3D.

```
src/missions/
├── types.ts            ← le format (MissionDef et ses morceaux), commenté champ par champ
├── index.ts            ← le registre : MISSIONS = [BIJOUTERIE, DISQUAIRE, VILLA, FOURGON, ENTREPOT, BANQUE, BATEAU, CASINO_HEIST]
├── site.ts             ← l'emprise d'une mission (footprint, ou celle de son bâtiment)
├── disquaire.ts        ← mission « données seules » (intérieur standard)
├── bijouterie.ts       ← mission avec un intérieur sur mesure (hook buildInterior)
├── bijouterie.decor.ts ← cet intérieur sur mesure
├── villa.ts            ← mission hors du centre-ville, sans bâtiment (footprint)
├── villa.decor.ts      ← la demeure : cinq pièces, grille à cadenas (interaction)
├── fourgon.ts          ← une cible qui roule : itinéraire, arrêts, gardes (heists/Convoy.ts)
├── entrepot.ts         ← un hangar creux du port (footprint) : trois gardes, deux caméras
├── entrepot.decor.ts   ← l'entrepôt : cage à cadenas (interaction), bureau, caisses, butin sur mesure
├── banque.ts           ← un bâtiment du centre-ville (building) : deux gardiens, trois caméras, 3 étoiles
├── banque.decor.ts     ← la banque : lasers (update), porte ronde (combinaison ou perceuse), chambre forte
├── bateau.ts           ← une cible à l'heure (window) : le cargo n'est à quai que de 19 h à 5 h
├── bateau.decor.ts     ← le cargo : coque, passerelle, rouf sur le pont, arrivée et départ (update)
├── casino.ts           ← le grand final : la salle de comptage derrière la salle de jeu (footprint)
└── casino.decor.ts     ← vestiaire, pupitre de la sécurité (grille, caméras), salle de comptage
```

## En 6 étapes

### 1. Choisir un bâtiment

Prends un bâtiment de `src/data/downtown.ts` dont la façade est au **nord ou au sud** (`facing: 'N'`
ou `'S'`), puis ajoute-lui `interior: 4.8`. Le rez-de-chaussée est alors creux, et sa vitrine laisse
voir l'intérieur. La façade donne sur la rue et l'arrière sur la ruelle : c'est par là qu'on
entre en douce.

Toutes les coordonnées sont en **mètres, dans le repère du monde** : X vers l'est, Z vers le sud.
Les angles `facing` et `rot` suivent cette convention :

| angle   | regarde vers |
|---------|--------------|
| `0`     | le sud (+Z)  |
| `π/2`   | l'est (+X)   |
| `π`     | le nord (−Z) |
| `-π/2`  | l'ouest (−X) |

> Astuce : en `npm run dev`, tape `__game.player.position` dans la console du navigateur pour
> lire la position de Johnny. C'est le plus simple pour placer un garde, un meuble ou la camionnette.

### 2. Copier `disquaire.ts`

Copie `disquaire.ts` en `monCoup.ts`, puis renomme la constante (`export const MON_COUP: MissionDef`).
Remplis les champs suivants :

| champ | rôle |
|-------|------|
| `id` | identifiant unique, utilisé pour la sauvegarde et la zone de discrétion. **Ne plus le changer** une fois publié. |
| `title`, `district`, `place`, `prize` | textes du tableau des plans, du bilan et des répliques (`{lieu}` = `place`) |
| `rep` | réputation à partir de laquelle Tony propose le coup |
| `icon` | icône de la mini-carte et de la fiche |
| `approaches` | `'discret'`, `'deguise'`, `'force'` ; `'deguise'` n'a de sens qu'avec `hours` |
| `building` | l'`id` du bâtiment choisi à l'étape 1 |
| `hours` | heures d'ouverture ; sans elles, la boutique est toujours fermée |

### 3. Décrire la coque et le butin

- **`shell`** : épaisseur des murs, sol et plafond. Indique aussi :
  - la **porte de service** dans le mur arrière (`at` = sa position en x) ;
  - une **cloison** facultative entre la boutique et la réserve, avec un passage et un panneau ;
  - les sols (`damier`, `parquet`, `beton`, `moquette`), les couleurs et les plafonniers.
- **`alarm`** : le boîtier d'alarme, sur le mur extérieur côté ruelle, près de la porte de service.
- **`loot`** : liste du butin. **Exactement un** élément a `target: true` : c'est l'objet à
  rapporter à la planque pour réussir le coup. Il y a cinq types :

  | `kind` | ce qui se passe |
  |--------|-----------------|
  | `safe` | coffre-fort : mini-jeu de la molette (`facing` = côté de la porte) |
  | `showcase` | vitrine basse : on découpe le verre en maintenant E |
  | `pedestal` | objet seul sous une cloche de verre, sur un socle |
  | `grab` | à ramasser en maintenant E (bac, tiroir, étagère) |
  | `painting` | tableau accroché au mur : on découpe la toile en maintenant E, le cadre reste (`size` = largeur × hauteur, `facing` = vers la pièce) |

  `item` choisit l'objet modélisé : `jewels`, `diamond`, `sax`, `records`, `cash`, `gold`, `trophy` ou `egg` ;
  pour un `painting`, il choisit la toile : `portrait`, `seascape` (ou un paysage de palmiers par défaut).
  `mark` rend l'objet photographiable et l'affiche sur le plan du tableau.
- **`props`** (facultatif) : le décor, pris dans un catalogue : `counter`, `register`, `shelf`,
  `recordBin`, `crate`, `desk`, `plant`, `poster` (avec `text`), `speaker`, `rug`, `sofa`, `lamp`,
  et pour une maison : `piano`, `bookcase`, `armchair`, `table`, `lowTable`, `statue`, `fireplace`,
  `stove`, `fridge`, `cabinet`, `stairs`, `chandelier` (`length` = hauteur sous plafond), `frame`
  (`text` = la toile), `window` (avec rideaux), `console`.
  Les meubles ont des collisions.

### 4. La zone de discrétion

`zone` reprend le format de `src/data/stealth.ts`.

- **Le rectangle** : en général, l'intérieur moins l'épaisseur des murs.
- **`entrances`** : l'endroit où le garde raccompagne Johnny, en général la porte de service vers
  la ruelle (`outX`, `outZ` pointent vers l'extérieur).
- **`lights`** : les veilleuses ; on y est visible la nuit.
- **`portals`** : les passages de la cloison, pour que les gardes la traversent.
- **`guards`** : chaque garde a une ronde (`route`), avec ses pauses (`wait`) et la direction où il regarde (`look`).
- **`cameras`** : position, direction, balayage et période.

La zone est enregistrée automatiquement : il n'y a rien à ajouter dans `stealth.ts`.

### 5. Tony, Harlow, la diversion, les textes

- **`contact`** : l'emplacement de la camionnette dans la rue, devant la boutique, et la place
  où Tony attend sur le trottoir.
- **`harlow`** : l'endroit où l'inspecteur fait les cent pas, sur le trottoir, après le coup.
- **`diversion`** : les points où Tony fait diversion. `day` (devant la vitrine) ne sert que
  s'il y a des heures d'ouverture ; `night` (le point le plus loin de Johnny) sert de nuit.
- **`lines`** : seule l'`intro` est obligatoire. Les autres répliques ont une version générique dans
  `src/heists/lines.ts` (`DEFAULT_LINES`), où `{lieu}` est remplacé par `place`. Surcharge celles
  qui comptent pour l'histoire : `safeOpen`, `harlow`, `harlowHint`, `nightClosed`, `objArmed`…
- **`headlines`** et **`repeat`** : la une du journal pour chaque approche, et pour les coups
  répétés (`{n}` = le nombre de fois). Il y a des titres génériques pour ce qui manque.

### 6. L'enregistrer

```ts
// src/missions/index.ts
import { MON_COUP } from './monCoup';
export const MISSIONS: MissionDef[] = [BIJOUTERIE, DISQUAIRE, MON_COUP];
```

Pour transformer un des coups « à venir » du tableau (`FUTURE` dans `src/data/progress.ts` :
`fourgon`, `casino`, `banque`…), reprends le même `id` : la mission remplace
automatiquement la fiche grisée.

C'est fini. Lance `npm run dev`, monte la réputation si besoin
(`__game.progress.data.reputation = 500`), puis choisis le coup au tableau des plans de la planque.
Tony se gare devant la boutique.

## Aller plus loin : un intérieur sur mesure

Quand l'intérieur standard ne suffit pas (la bijouterie, avec ses vitrines en arc et son comptoir
en marbre), ajoute le hook `buildInterior` :

```ts
buildInterior: ({ scene, physics, mission }) => new MonDecor(scene, physics, mission),
```

`MonDecor` implémente l'interface `MissionInterior` de `types.ts` :
- `serviceDoor` ;
- `setOpen`, `isTaken` / `take`, `isUnlocked` / `unlock` ;
- `setAlarmCut`, `reset`, `update`.

Les outils communs (porte animée, `Builder`, textures damier et parquet, vitres) sont dans
`src/heists/InteriorKit.ts`. Prends `bijouterie.decor.ts` comme modèle.

## Une cible sans bâtiment : `footprint` (la villa)

Une mission n'est pas obligée de vivre dans un immeuble de `downtown.ts`. La villa Montclair
donne directement son emprise au sol :

```ts
footprint: { x0: -174, x1: -162, z0: -15.5, z1: 15.5, facing: 'N' },
```

`facing` dit où est la façade (`'N'` : l'arrière, côté porte de service, est au sud). Le moteur,
le plan du tableau et les renseignements de Tony lisent cette emprise via `missionFootprint()`
(`site.ts`) ; sans `footprint`, c'est celle du `building`.

Le plan punaisé au tableau peut aussi être décrit par la mission (`plan`) : noms des côtés
(`front`, `back`, par exemple « JARDIN » et « ALLÉE DE SERVICE »), pièces nommées (`rooms`) et
cloisons en tirets (`walls`).

Un intérieur sur mesure peut enfin proposer **ses propres actions** avec `interaction(p)` : il
reçoit la position de Johnny et renvoie `{ id, label, hold, run }` (ou `null`). C'est ainsi que
la villa fait « Couper le cadenas » de la grille des jardiniers. Le butin, l'alarme et les
meubles se posent avec `Furnishing` (`src/heists/Furnishing.ts`), le même code que l'intérieur
standard : prends `villa.decor.ts` comme modèle.

## Une cible qui roule : le fourgon (jalon 13)

`fourgon.ts` n'a **ni `shell` ni `alarm`** : tout passe par `buildInterior`, qui renvoie un
`Convoy` (`src/heists/Convoy.ts`). Le `Convoy` lit seulement son `ConvoyDef` : la boucle de
l'itinéraire (`route`, coins sur l'axe des rues), les arrêts (`stops` : durée, nom, `guards`
pour faire descendre les gardes de la zone, `garage` pour l'arrêt où il passe la nuit), les
heures, les vitesses, le blindage, les couleurs et l'inscription. Pour un autre véhicule (le
train de l'or ?), on peut écrire une autre boucle et d'autres arrêts sans toucher au code.

Pour qu'un intérieur gère lui-même son butin, le moteur lui prête des **actions**
(`ctx.heist`, type `HeistActions`) : `take(id)` (comptes, fanfare, répliques), `crime(x, z)`
(flagrant délit si quelqu'un voit), `alarm(x, z)`, `radio`, `toast`, `johnny()`, `cars()`,
`blockTraffic(b)` (un obstacle mobile que le trafic respecte) et `active()`, `hours()`. Il
reçoit aussi `ctx.stealth` (pour ses gardes) et `ctx.audio`.

Hooks facultatifs d'un `MissionInterior`, utilisés par le fourgon :

- `fixedUpdate(dt)` : appelé au pas fixe de la physique (déplacer un véhicule) ;
- `objective()` et `waypoint()` : objectif et repère de la mini-carte tant que la cible n'est
  pas prise (`null` : ceux du moteur) ;
- `isPrivate(p)` : la zone n'est privée que par moments (fourgon arrêté devant l'hôtel) ;
- `onCarImpact(force, x, z)` : la voiture de Johnny a percuté quelque chose ;
- `center()` : où est la cible en ce moment (pour Tony).

Côté zone de discrétion : `stars` (étoiles quand l'alarme part, 1 par défaut ; 2 pour le
fourgon et la bijouterie) et `quiet` (pas d'annonce « ouvert au public » en y entrant).

Au tableau des plans, `plan.route` et `plan.stops` dessinent l'itinéraire à la place du
bâtiment, et `plan.approaches` renomme une manière (« À l'arrêt, en douce »). Les places de
parking et le mobilier urbain évitent les arrêts (`plan.stops` et `CLEAR_ZONES`).

## Une cible à l'heure : le bateau (jalon 19)

`bateau.ts` donne une **fenêtre** à la mission : `window: { from: 19, to: 5 }` (elle peut passer
minuit). Le moteur en tire trois choses, sans code dans la mission :

- Tony ne lance le coup que s'il reste **au moins 1 h** avant la fin (sinon réplique `gone`) ;
- tant que la cible n'est pas prise, l'objectif commence par un **compte à rebours**
  (`objClock`, `{t}` = le temps restant ; il clignote en rouge sous 1 h) ;
- si la fenêtre se ferme avant la cible, la mission **rate** (`FailReason` `'missed'`) : réplique
  `missed`, le matériel est perdu, mais **aucun soupçon** de Harlow (personne n'a rien vu).

Un intérieur peut aussi faire rater la mission lui-même avec `ctx.heist.miss()`.

Le cargo (`bateau.decor.ts`) arrive et repart en glissant sur l'eau ; tant qu'il est au large,
ses collisions sont coupées et ses marins absents (gardes `when: 'closed'` +
`stealth.setOpen`). Il ne part jamais avec Johnny à bord. `shell.floor` place l'intérieur sur
le pont (1,55 m) : le rouf est posé sur le navire, pas sur le quai.

Quand une cloison a **plusieurs portes**, bornez chaque passage (`portals: { x, z, x0, x1 }`) :
le garde prend celui dont l'intervalle contient sa destination, puis sa position.

## Vérifier

- `npm run build` doit passer, avec TypeScript strict.
- En jeu, vérifie :
  - Tony est garé devant la bonne boutique ;
  - le boîtier d'alarme réagit (E) ;
  - la porte de service s'ouvre ou se force ;
  - chaque butin affiche son invitation ;
  - la cible déclenche la fanfare ;
  - à la planque, la une puis le bilan s'affichent, et Harlow attend devant la boutique.
