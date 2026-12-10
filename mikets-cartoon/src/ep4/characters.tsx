import React from 'react';
import {C, STROKE} from '../theme';
import {rand} from '../lib/anim';
import {Arm, Eye, Mood, Mouth} from '../components/Face';

/** Expression des sourcils : calme, dur (Chimon et Lévi), triste ou effrayé. */
export type Brow = 'calm' | 'hard' | 'sad' | 'fear';

export type HebrewLook = {
  /** Manteau (couleur qui distingue chaque frère). */
  coat: string;
  /** Bande et liseré du manteau. */
  stripe: string;
  /** Tunique de dessous (visible au col et aux manches). */
  tunic?: string;
  skin?: string;
  hair?: string;
  /** Barbe : aucune, courte, longue (Yaakov). */
  beard?: 'none' | 'short' | 'full' | 'long';
  beardColor?: string;
  /** Coiffe : tissu noué (keffieh) ou cheveux nus. */
  headcloth?: string | null;
  band?: string;
  /** Vieillesse : dos voûté, rides, cheveux blancs. */
  old?: boolean;
  /** Taille relative (Yehouda un peu plus grand, Binyamin plus petit). */
  size?: number;
  /** Lion brodé sur le manteau de Yehouda. */
  emblem?: 'lion' | null;
};

export type HebrewPose = {
  walk?: number;
  walkPhase?: number;
  head?: number;
  nearArm?: [number, number];
  farArm?: [number, number];
  mouth?: number;
  mood?: Mood;
  brow?: Brow;
  eyeOpen?: number;
  lookX?: number;
  lookY?: number;
  /** 0..1 : s'agenouille. */
  kneel?: number;
  /** 0..1 : se prosterne, front vers le sol (avec kneel). */
  bow?: number;
  /** 0..1 : larmes qui coulent. */
  tears?: number;
  /** Bâton de berger tenu par la main éloignée. */
  staff?: boolean;
  /** Ce que tient la main proche. */
  held?: React.ReactNode;
  /** Ce que tient la main éloignée. */
  farHeld?: React.ReactNode;
  /** Tremblement (peur) en unités. */
  shake?: number;
};

const Tear: React.FC<{x: number; y: number; t: number}> = ({x, y, t}) => (
  <path
    transform={`translate(${x},${y + t * 46}) scale(${0.7 + t * 0.3})`}
    d="M 0,-12 C 6,-2 9,4 9,8 A 9,9 0 0 1 -9,8 C -9,4 -6,-2 0,-12 Z"
    fill="#8FD3FF"
    stroke="#2E6FA8"
    strokeWidth={2.5}
    opacity={1 - t * 0.6}
  />
);

/**
 * Un homme de la famille de Yaakov : longue tunique, manteau rayé, keffieh, barbe.
 * Un seul modèle pour les frères, Binyamin et Yaakov (couleurs, barbe, âge différents).
 * Origine : entre les pieds. `dir` = 1 regarde à droite, -1 à gauche.
 */
export const Hebrew: React.FC<{
  x: number;
  y: number;
  uid: string;
  frame: number;
  look: HebrewLook;
  pose?: HebrewPose;
  scale?: number;
  dir?: 1 | -1;
  seed?: number;
}> = ({x, y, uid, frame, look, pose = {}, scale = 1, dir = 1, seed = 0}) => {
  const {
    coat,
    stripe,
    tunic = '#F1E4C8',
    skin = '#D9A070',
    hair = '#3A2418',
    beard = 'short',
    beardColor,
    headcloth = null,
    band = '#5A3A22',
    old = false,
    size = 1,
    emblem = null,
  } = look;
  const {
    walk = 0,
    walkPhase = 0,
    head = 0,
    nearArm = [4, 6],
    farArm = [-6, -8],
    mouth = 0,
    mood = 'neutral',
    brow = 'calm',
    eyeOpen = 1,
    lookX = 0.5,
    lookY = 0,
    kneel = 0,
    bow = 0,
    tears = 0,
    staff = false,
    held,
    farHeld,
    shake = 0,
  } = pose;
  const shade = '#B87C4E';
  const bcol = beardColor ?? (old ? '#F4F1EA' : hair);
  const hairCol = old ? '#E9E4DA' : hair;
  const swing = Math.sin(walkPhase) * 20 * walk;
  const bob = -Math.abs(Math.cos(walkPhase)) * 6 * walk;
  const breathe = Math.sin(frame * 0.07 + seed) * 1.5;
  const tremble = shake ? Math.sin(frame * 2.3 + seed) * shake : 0;
  const hunch = old ? 8 : 0;
  const sink = kneel * 110;
  const bend = bow * 68 + hunch;
  const browY = brow === 'sad' || brow === 'fear' ? -20 : -24;
  const browPath =
    brow === 'hard'
      ? 'M -4,-30 Q 12,-24 28,-16 M 36,-16 Q 46,-24 56,-28'
      : brow === 'sad'
        ? 'M -2,-18 Q 12,-28 28,-30 M 36,-30 Q 46,-28 54,-20'
        : brow === 'fear'
          ? 'M -2,-28 Q 12,-38 28,-34 M 36,-34 Q 46,-38 54,-30'
          : `M -2,${browY} Q 12,${browY - 8} 26,${browY - 2} M 36,${browY - 2} Q 44,${browY - 7} 52,${browY}`;

  const foot = (fx: number, ang: number, dark: boolean) => (
    <g transform={`translate(${fx},-60) rotate(${ang})`}>
      <rect x={-13} y={0} width={26} height={58} rx={12} fill={dark ? shade : skin} stroke={C.outline} strokeWidth={STROKE} />
      <path d="M -14,52 Q -16,66 2,66 L 30,66 Q 42,66 38,58 Q 30,48 12,48 Z" fill="#7A4A22" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
    </g>
  );

  const robe = 'M -56,-276 Q -60,-292 -38,-292 L 42,-292 Q 64,-292 60,-276 L 78,-34 Q 2,-16 -76,-34 Z';
  const PIV = -170;
  const body = (
    <g>
      <path d={robe} fill={coat} />
      <g clipPath={`url(#${uid}-robe)`}>
        {/* tunique claire visible devant */}
        <path d="M 4,-300 L 60,-300 L 84,-20 L 22,-20 Z" fill={tunic} />
        {/* bandes du manteau */}
        <path d="M -2,-300 L 10,-20" stroke={stripe} strokeWidth={14} />
        <path d="M -48,-300 L -60,-20" stroke={stripe} strokeWidth={9} opacity={0.85} />
        <rect x={-90} y={-60} width={180} height={12} fill={stripe} />
        <path d="M -80,-300 L -40,-300 L -52,-20 L -90,-20 Z" fill="#000000" opacity={0.08} />
        {emblem === 'lion' ? (
          <g transform="translate(-30,-180)">
            <circle r={22} fill={C.gold} stroke={C.outline} strokeWidth={3} />
            <circle r={12} fill="#C9762A" stroke={C.outline} strokeWidth={2.5} />
            <circle cx={-4} cy={-3} r={2.5} fill={C.outline} />
            <circle cx={4} cy={-3} r={2.5} fill={C.outline} />
          </g>
        ) : null}
      </g>
      <path d={robe} fill="none" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
      {/* ceinture */}
      <path d="M -60,-206 Q 0,-192 64,-206 L 65,-186 Q 0,-172 -62,-186 Z" fill={band} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
      {/* col */}
      <path d="M -20,-292 Q 4,-262 30,-292" fill={tunic} stroke={C.outline} strokeWidth={STROKE} />
    </g>
  );
  const rot = `rotate(${bend} 0 ${PIV})`;
  return (
    <g transform={`translate(${x + tremble},${y}) scale(${scale * size * dir},${scale * size})`}>
      <defs>
        <clipPath id={`${uid}-robe`}>
          <path d={robe} />
        </clipPath>
        <clipPath id={`${uid}-ground`}>
          <rect x={-400} y={-900} width={800} height={906} />
        </clipPath>
        <clipPath id={`${uid}-low`}>
          <rect x={-200} y={PIV - 6} width={400} height={400} />
        </clipPath>
        <clipPath id={`${uid}-up`}>
          <rect x={-300} y={-700} width={600} height={700 + PIV + 20} />
        </clipPath>
      </defs>
      <ellipse cx={4} cy={6} rx={84 + kneel * 40} ry={14} fill="#3A2218" opacity={0.2} />
      <g clipPath={`url(#${uid}-ground)`}>
        <g transform={`translate(0,${bob + sink})`}>
          {kneel < 0.5 ? (
            <>
              {foot(20, -swing, true)}
              {foot(-14, swing, false)}
            </>
          ) : null}
          <g transform={`translate(0,${breathe})`}>
            {/* bras éloigné */}
            <g transform={rot}>
              <Arm shoulder={[40, -262]} upper={farArm[0] - swing * 0.6} fore={farArm[1]} upperLen={64} foreLen={60} width={26} skin={shade} sleeve={coat}>
                {staff ? (
                  <g transform={`rotate(${-(farArm[0] - swing * 0.6 + farArm[1]) - bend})`}>
                    <path d="M 0,-150 L 0,250" stroke={C.outline} strokeWidth={16} strokeLinecap="round" />
                    <path d="M 0,-150 L 0,250" stroke="#8A5A2B" strokeWidth={9} strokeLinecap="round" />
                    <path d="M 0,-150 Q 0,-196 30,-196 Q 52,-196 52,-172" fill="none" stroke={C.outline} strokeWidth={16} strokeLinecap="round" />
                    <path d="M 0,-150 Q 0,-196 30,-196 Q 52,-196 52,-172" fill="none" stroke="#8A5A2B" strokeWidth={9} strokeLinecap="round" />
                  </g>
                ) : null}
                {farHeld}
              </Arm>
            </g>
            {/* bas de la tunique (immobile) puis haut du corps (s'incline) */}
            <g clipPath={`url(#${uid}-low)`}>{body}</g>
            <g transform={rot}>
              <g clipPath={`url(#${uid}-up)`}>{body}</g>
              {/* tête */}
              <g transform={`translate(4,-290) rotate(${head + hunch * 0.5})`}>
                <rect x={-15} y={-18} width={32} height={28} rx={10} fill={shade} stroke={C.outline} strokeWidth={STROKE} />
                <g transform="translate(4,-60)">
                  {headcloth ? <path d="M -60,-20 Q -84,40 -70,96 L -30,96 Q -40,40 -30,10 Z" fill={headcloth} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" /> : null}
                  <ellipse cx={-52} cy={6} rx={12} ry={16} fill={skin} stroke={C.outline} strokeWidth={STROKE} />
                  <ellipse cx={0} cy={0} rx={60} ry={62} fill={skin} stroke={C.outline} strokeWidth={STROKE} />
                  <ellipse cx={30} cy={22} rx={14} ry={8} fill="#F08A6E" opacity={old ? 0.25 : 0.4} />
                  {old ? <path d="M -10,-40 q 14,-6 28,0 M -6,-48 q 12,-5 24,0" fill="none" stroke={shade} strokeWidth={3.5} strokeLinecap="round" /> : null}
                  {headcloth ? (
                    <g>
                      <path d="M -64,10 C -76,-50 -40,-84 2,-84 C 44,-84 70,-56 64,-14 Q 40,-44 0,-44 Q -40,-42 -64,10 Z" fill={headcloth} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
                      <path d="M -60,-30 Q 0,-64 62,-28" fill="none" stroke={C.outline} strokeWidth={15} strokeLinecap="round" />
                      <path d="M -60,-30 Q 0,-64 62,-28" fill="none" stroke={band} strokeWidth={9} strokeLinecap="round" />
                    </g>
                  ) : (
                    <path
                      d="M -60,6 C -72,-44 -44,-78 -2,-78 C 36,-78 60,-56 60,-22 C 44,-40 24,-46 4,-42 C -18,-38 -30,-24 -40,-6 C -44,4 -46,14 -50,22 Z"
                      fill={hairCol}
                      stroke={C.outline}
                      strokeWidth={STROKE}
                      strokeLinejoin="round"
                    />
                  )}
                  {beard === 'short' ? (
                    <path d="M -38,20 Q -30,74 14,80 Q 52,74 56,18 Q 30,40 8,40 Q -20,42 -38,20 Z" fill={bcol} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
                  ) : beard === 'full' ? (
                    <path d="M -46,6 Q -46,96 12,104 Q 62,96 60,10 Q 32,40 8,40 Q -22,40 -46,6 Z" fill={bcol} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
                  ) : beard === 'long' ? (
                    <path d="M -48,0 Q -56,120 0,176 Q 20,150 30,170 Q 66,110 60,4 Q 34,38 8,38 Q -24,38 -48,0 Z" fill={bcol} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
                  ) : null}
                  {beard === 'long' ? <path d="M -10,80 q 6,40 0,70 M 20,80 q 6,40 2,60" fill="none" stroke="#CFC8BC" strokeWidth={4} strokeLinecap="round" /> : null}
                  <path d={browPath} fill="none" stroke={old ? '#D9D3C8' : hair} strokeWidth={old ? 9 : 6} strokeLinecap="round" />
                  <Eye cx={12} cy={-4} rx={12} ry={15} open={eyeOpen * (old ? 0.85 : 1)} lookX={lookX} lookY={lookY} uid={`${uid}-l`} />
                  <Eye cx={44} cy={-4} rx={9} ry={14} open={eyeOpen * (old ? 0.85 : 1)} lookX={lookX} lookY={lookY} uid={`${uid}-r`} />
                  <path d="M 32,6 Q 46,16 32,24" fill="none" stroke={shade} strokeWidth={5} strokeLinecap="round" />
                  {beard === 'long' || beard === 'full' ? <path d="M 4,26 Q 28,18 54,26" fill="none" stroke={bcol} strokeWidth={10} strokeLinecap="round" /> : null}
                  <g transform="translate(28,38)">
                    <Mouth open={mouth} w={14} frame={frame} uid={uid} mood={mood} />
                  </g>
                  {tears > 0
                    ? [0, 1].map((k) => {
                        const t = (frame * 0.03 + k * 0.5 + rand(seed) * 0.3) % 1;
                        return (
                          <g key={k} opacity={tears}>
                            <Tear x={k ? 44 : 10} y={14} t={t} />
                          </g>
                        );
                      })
                    : null}
                </g>
              </g>
              {/* bras proche */}
              <Arm shoulder={[-34, -260]} upper={nearArm[0] + swing * 0.6} fore={nearArm[1]} upperLen={64} foreLen={60} width={27} skin={skin} sleeve={coat}>
                {held}
              </Arm>
            </g>
          </g>
        </g>
      </g>
      {kneel > 0 ? <ellipse cx={-6} cy={-8} rx={70 + kneel * 30} ry={24 * kneel} fill={coat} stroke={C.outline} strokeWidth={STROKE} /> : null}
    </g>
  );
};

/** La famille : couleurs fixes pour qu'on reconnaisse chacun d'une scène à l'autre. */
export const FAMILY = {
  yaakov: {coat: '#6A4C8C', stripe: '#E8D9A8', tunic: '#F4EEDF', beard: 'long', old: true, headcloth: '#EDE3CF', band: '#8A6A3A', skin: '#D9A070'},
  reouven: {coat: '#B23A2A', stripe: '#F2C14E', beard: 'full', hair: '#4A2A1A', headcloth: null, band: '#6E3F1E', size: 1.02},
  chimon: {coat: '#2F5D3A', stripe: '#141414', beard: 'full', hair: '#1E1410', headcloth: '#3A3A2E', band: '#141414', skin: '#C98A5C'},
  levi: {coat: '#24395E', stripe: '#141414', beard: 'short', hair: '#1E1410', headcloth: '#3E3A44', band: '#141414', skin: '#C98A5C'},
  yehouda: {coat: '#C9862A', stripe: '#7A2A1E', beard: 'full', hair: '#2E1C14', headcloth: '#F2E2B8', band: '#7A2A1E', size: 1.08, emblem: 'lion'},
  issachar: {coat: '#3E7FB0', stripe: '#F7F1E0', beard: 'short', hair: '#3A2418', headcloth: '#F7F1E0'},
  zevouloun: {coat: '#2DA0A0', stripe: '#F7BE2D', beard: 'short', hair: '#5A3A22'},
  dan: {coat: '#8E4AA8', stripe: '#F2C14E', beard: 'short', hair: '#2E1C14', headcloth: '#E6D2A6'},
  naftali: {coat: '#7FA83A', stripe: '#5A3A22', beard: 'short', hair: '#6E3F1E'},
  gad: {coat: '#D2492E', stripe: '#1E1410', beard: 'full', hair: '#2E1C14', headcloth: '#B8A27A'},
  acher: {coat: '#E0A23A', stripe: '#6A3A8C', beard: 'short', hair: '#4A2A1A', headcloth: '#FBF3E0'},
  binyamin: {coat: '#5DA9E9', stripe: '#FBF3E0', beard: 'none', hair: '#4A2A1A', size: 0.92, skin: '#E6AE7C'},
} satisfies Record<string, HebrewLook>;

export type Member = keyof typeof FAMILY;
/** Les dix frères descendus en Égypte (sans Binyamin). */
export const TEN: Member[] = ['reouven', 'chimon', 'levi', 'yehouda', 'issachar', 'zevouloun', 'dan', 'naftali', 'gad', 'acher'];
