import type { FloorStyle } from '../missions/types';

/**
 * Les boutiques et les halls qu'on peut visiter (jalon 15) : les bâtiments du centre-ville qui
 * ont une vraie enseigne s'ouvrent au public. Leur rez-de-chaussée est creux (`interior` dans
 * `downtown.ts`) et `shops/ShopInterior.ts` y construit l'aménagement de leur thème.
 *
 * Restent fermés : la banque (casse n° 5), le commissariat, les bureaux sans vitrine, les lieux
 * de mission (Diamond Row, Hi-Fi Records), la planque et les casinos du Strip.
 */

export type ShopTheme =
  | 'diner' | 'cafe' | 'bakery' | 'barber' | 'tailor' | 'laundromat' | 'pharmacy'
  | 'hardware' | 'shoes' | 'radio' | 'hotel' | 'motel' | 'gazette' | 'cinema';

export interface ShopDef {
  /** L'id du bâtiment dans `BUILDINGS`. */
  building: string;
  theme: ShopTheme;
  /** Nom annoncé à l'entrée. */
  name: string;
  icon: string;
  /** Heures d'ouverture [ouverture, fermeture[ ; absent = ouvert jour et nuit. */
  hours?: [number, number];
  floor: FloorStyle;
  /** Murs et boiseries. */
  walls: string;
  trim: string;
  /** Le commerçant : son nom et ce qu'il dit quand on lui parle (E). */
  clerk: { name: string; suit: string; lines: string[] };
}

export const SHOPS: ShopDef[] = [
  { building: 'diner', theme: 'diner', name: "Molly's Diner", icon: '🍔', floor: 'damier', walls: '#f6e7c8', trim: '#2ec4b6',
    clerk: { name: 'Molly', suit: '#ff4f9a', lines: [
      'Café ? Il est frais depuis… ce matin. Disons ce matin.',
      'La tarte aux pommes du jour, chéri. Comme hier, et comme demain.',
      'Les flics du 1st Precinct viennent ici à 7 h pile. Je dis ça, je dis rien.',
    ] } },
  { building: 'cafe', theme: 'cafe', name: 'Café Napoli', icon: '☕', hours: [7, 23], floor: 'parquet', walls: '#f3dcc0', trim: '#3fae6a',
    clerk: { name: 'Enzo', suit: '#f6eedc', lines: [
      'Un espresso, serré, comme à Naples.',
      'Ici on ne pose pas de questions, on boit son café.',
      'Mon cousin travaille au port. Il dit que les Moretti font livrer la nuit…',
    ] } },
  { building: 'bakery', theme: 'bakery', name: 'Bakery', icon: '🥐', hours: [6, 19], floor: 'damier', walls: '#fff3e0', trim: '#c7604a',
    clerk: { name: 'Rosa', suit: '#ffffff', lines: [
      'Les croissants sortent du four. Servez-vous des yeux, c\'est gratuit.',
      'Le pain d\'hier est à moitié prix. Celui d\'avant-hier, on en fait des cailloux.',
    ] } },
  { building: 'barber', theme: 'barber', name: 'Barber', icon: '💈', hours: [8, 20], floor: 'damier', walls: '#dcecf5', trim: '#3a6ea5',
    clerk: { name: 'Lou', suit: '#ffffff', lines: [
      'Une coupe ? Avec ce chapeau, personne ne verra la différence.',
      'Un barbier entend tout. Et il oublie tout. Pour le bon prix.',
    ] } },
  { building: 'tailor', theme: 'tailor', name: "Sal's Tailor", icon: '🧵', hours: [9, 19], floor: 'parquet', walls: '#efe2c4', trim: '#2d2366',
    clerk: { name: 'Sal', suit: '#2d2366', lines: [
      'Un costume bien coupé, et on vous prend pour un banquier.',
      'Ce bleu nuit vous irait à merveille. Il ne se voit pas dans le noir.',
    ] } },
  { building: 'laundromat', theme: 'laundromat', name: 'Laundromat', icon: '🧺', hours: [6, 24], floor: 'beton', walls: '#dff3ee', trim: '#2ec4b6',
    clerk: { name: 'Mme Park', suit: '#2ec4b6', lines: [
      'Machine n° 4 en panne. Comme toujours.',
      'Vous ne seriez pas le premier à venir laver… autre chose que du linge.',
    ] } },
  { building: 'pharmacy', theme: 'pharmacy', name: 'Drugstore', icon: '💊', hours: [8, 22], floor: 'damier', walls: '#f6f1ea', trim: '#e8364f',
    clerk: { name: 'Dr Whitman', suit: '#ffffff', lines: [
      'Pour les nerfs ? Un milk-shake au comptoir. Ça soigne tout.',
      'Sans ordonnance, je ne vends que des pastilles à la menthe.',
    ] } },
  { building: 'hardware', theme: 'hardware', name: 'Hardware & Tools', icon: '🔧', hours: [8, 19], floor: 'beton', walls: '#e6d9c0', trim: '#2c3a46',
    clerk: { name: 'Gus Sr.', suit: '#c7604a', lines: [
      'Des pinces coupantes ? Pour le jardin, j\'imagine.',
      'Les meilleurs crochets de serrure de la ville… euh, de rideau. De rideau.',
    ] } },
  { building: 'shoes', theme: 'shoes', name: 'Shoes', icon: '👞', hours: [9, 20], floor: 'parquet', walls: '#ffe3ec', trim: '#ff4f9a',
    clerk: { name: 'Dolores', suit: '#ff4f9a', lines: [
      'Des semelles de crêpe : on ne vous entend pas marcher.',
      'Le cuir italien, ça se mérite. Et ça se paie.',
    ] } },
  { building: 'radio', theme: 'radio', name: 'TV & Radio', icon: '📻', hours: [9, 20], floor: 'parquet', walls: '#ffe6d1', trim: '#ff8c42',
    clerk: { name: 'Mickey', suit: '#ff8c42', lines: [
      'La télé en couleur, c\'est l\'avenir. Pour l\'instant, c\'est gris.',
      'Ce poste capte même les fréquences de la police. Purement par hasard.',
    ] } },
  { building: 'hotel', theme: 'hotel', name: 'Hôtel Coral', icon: '🏨', floor: 'damier', walls: '#ffd9e2', trim: '#2ec4b6',
    clerk: { name: 'Bernard', suit: '#2ec4b6', lines: [
      'Bienvenue à l\'Hôtel Coral. Nous sommes complets, comme chaque soir.',
      'Le fourgon de la banque s\'arrête devant chaque jour. Nos clients adorent le spectacle.',
    ] } },
  { building: 'motel', theme: 'motel', name: 'Sunrise Motel', icon: '🛏️', floor: 'moquette', walls: '#ffe0c8', trim: '#2ec4b6',
    clerk: { name: 'Earl', suit: '#c9b48a', lines: [
      'Chambre 6, avec vue sur le parking. La 7 a vue sur la 6.',
      'Je ne demande pas les noms. Je demande l\'argent d\'avance.',
    ] } },
  { building: 'gazette', theme: 'gazette', name: 'The Sunset Gazette', icon: '📰', hours: [7, 22], floor: 'parquet', walls: '#efe9dc', trim: '#1c1630',
    clerk: { name: 'Miss Pike', suit: '#1c1630', lines: [
      'Un tuyau pour la une ? Le Fantôme de Diamond Row fait vendre.',
      'Le rédacteur en chef veut une photo du Fantôme. Floue, de préférence.',
    ] } },
  { building: 'cinema', theme: 'cinema', name: 'Cinéma Royale', icon: '🎬', hours: [12, 24], floor: 'moquette', walls: '#7a2b44', trim: '#e8b931',
    clerk: { name: 'Vinnie', suit: '#b3243b', lines: [
      'Ce soir : « Le Grand Casse ». Paraît que ça finit mal pour les voleurs.',
      'Pop-corn, 10 cents. Le beurre est en option, la place aussi.',
    ] } },
];
