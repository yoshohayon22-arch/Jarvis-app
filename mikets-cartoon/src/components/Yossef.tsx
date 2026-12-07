import React from 'react';
import {C, STROKE} from '../theme';
import {Arm, Eye, Mood, Mouth} from './Face';

export type YossefPose = {
  /** 0..1 : cycle de marche (jambes + bras) ; 0 = à l'arrêt. */
  walk?: number;
  walkPhase?: number;
  /** Inclinaison de la tête en degrés : + = baissée, - = levée vers le haut. */
  head?: number;
  headShake?: number;
  /** Bras proche du spectateur / bras éloigné : [épaule, coude]. */
  nearArm?: [number, number];
  farArm?: [number, number];
  mouth?: number;
  mood?: Mood;
  eyeOpen?: number;
  lookX?: number;
  lookY?: number;
  /** En prison : habit usé, barbe naissante. */
  prisoner?: boolean;
  /** Habit de lin blanc du vice-roi (épisode 2). */
  royal?: boolean;
  /** 0..1 : collier d'or (ravid) qui apparaît. */
  collar?: number;
  /** Anneau de Pharaon au doigt. */
  ring?: boolean;
  /** Ce qu'il tient dans la main proche (bébé, etc.). */
  held?: React.ReactNode;
};

/**
 * Yossef, 30 ans, tout juste sorti de prison : rasé, habit propre, regard calme.
 * Origine du repère : entre ses pieds, au sol. Il regarde vers la droite.
 * Découpé en parties (jambes, corps, bras, tête, yeux, bouche) animées séparément.
 */
export const Yossef: React.FC<{x: number; y: number; scale?: number; frame: number; pose: YossefPose}> = ({
  x,
  y,
  scale = 1,
  frame,
  pose,
}) => {
  const {
    walk = 0,
    walkPhase = 0,
    head = 0,
    headShake = 0,
    nearArm = [4, 6],
    farArm = [-6, -8],
    mouth = 0,
    mood = 'smile',
    eyeOpen = 1,
    lookX = 0.5,
    lookY = 0,
    prisoner = false,
    royal = false,
    collar = 0,
    ring = false,
    held,
  } = pose;
  const cloth = prisoner ? '#B89A78' : royal ? '#FFFFFF' : C.cream;
  const swing = Math.sin(walkPhase) * 24 * walk;
  const bob = -Math.abs(Math.cos(walkPhase)) * 7 * walk;
  const breathe = Math.sin(frame * 0.07) * 1.5;

  const leg = (hx: number, ang: number, shade: boolean) => (
    <g transform={`translate(${hx},-128) rotate(${ang})`}>
      <rect x={-15} y={0} width={30} height={118} rx={15} fill={shade ? C.skinYossefShade : C.skinYossef} stroke={C.outline} strokeWidth={STROKE} />
      <path d="M -16,112 Q -18,130 2,130 L 34,130 Q 46,130 42,120 Q 34,108 14,108 Z" fill="#8A5A2B" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
      <path d="M -14,104 L 16,104" stroke="#8A5A2B" strokeWidth={7} strokeLinecap="round" />
    </g>
  );

  return (
    <g transform={`translate(${x},${y}) scale(${scale})`}>
      {/* ombre au sol */}
      <ellipse cx={4} cy={6} rx={88} ry={15} fill="#3A2218" opacity={0.22} />
      <g transform={`translate(0,${bob})`}>
        {leg(22, -swing, true)}
        {/* bras éloigné (derrière le corps) */}
        <Arm shoulder={[42, -270 + breathe]} upper={farArm[0] - swing * 0.6} fore={farArm[1]} upperLen={66} foreLen={62} width={26} skin={C.skinYossefShade} sleeve={prisoner ? '#A58866' : '#EADFC4'} />
        {leg(-14, swing, false)}

        {/* tunique propre */}
        <g transform={`translate(0,${breathe})`}>
          <clipPath id="yo-tunic">
            <path d="M -58,-278 Q -62,-296 -38,-296 L 44,-296 Q 66,-296 62,-278 L 76,-116 Q 2,-96 -74,-116 Z" />
          </clipPath>
          <path d="M -58,-278 Q -62,-296 -38,-296 L 44,-296 Q 66,-296 62,-278 L 76,-116 Q 2,-96 -74,-116 Z" fill={cloth} />
          <g clipPath="url(#yo-tunic)">
            <path d="M -80,-300 L -30,-300 L -44,-90 L -90,-90 Z" fill={royal ? '#DCE8F2' : '#E6D8B8'} opacity={0.8} />
            {royal ? [-40, -10, 20, 50].map((px) => <path key={px} d={`M ${px},-290 L ${px + 6},-110`} stroke="#E4EDF4" strokeWidth={5} />) : null}
            {/* liseré rayé : clin d'œil à sa tunique d'autrefois */}
            {prisoner || royal ? null : ['#D2492E', '#F7BE2D', '#2DBDAE', '#2456B4', '#8E4AA8', '#D2492E', '#F7BE2D', '#2DBDAE', '#2456B4', '#8E4AA8'].map((c, i) => (
              <rect key={i} x={-80 + i * 16} y={-142} width={16} height={50} fill={c} />
            ))}
            {prisoner ? <path d="M -80,-120 l 20,-22 l 18,22 l 22,-26 l 20,26 l 22,-20 l 20,20 l 30,-24 L 90,-90 L -90,-90 Z" fill="#3A2218" opacity={0.35} /> : <rect x={-90} y={-148} width={180} height={royal ? 12 : 7} fill={royal ? C.gold : C.goldDark} />}
          </g>
          <path d="M -58,-278 Q -62,-296 -38,-296 L 44,-296 Q 66,-296 62,-278 L 76,-116 Q 2,-96 -74,-116 Z" fill="none" stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
          {/* ceinture */}
          <path d="M -63,-214 Q 0,-200 67,-214 L 68,-192 Q 0,-178 -65,-192 Z" fill={prisoner ? '#7A5A3A' : royal ? C.gold : C.lapis} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
          <path d="M 18,-196 L 12,-150 Q 22,-142 32,-150 L 34,-196 Z" fill={prisoner ? '#7A5A3A' : royal ? C.goldDark : C.lapis} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
          {/* encolure */}
          <path d="M -22,-296 Q 4,-268 30,-296" fill={C.skinYossef} stroke={C.outline} strokeWidth={STROKE} />
          {collar > 0 ? (
            <g transform={`translate(4,-292) scale(${collar})`} opacity={Math.min(1, collar * 2)}>
              {/* collier d'or fait de chaînons assemblés */}
              <path d="M -54,-2 Q 0,58 60,-2" fill="none" stroke={C.outline} strokeWidth={26} strokeLinecap="round" />
              <path d="M -54,-2 Q 0,58 60,-2" fill="none" stroke={C.gold} strokeWidth={17} strokeLinecap="round" />
              {Array.from({length: 9}).map((_, i) => {
                const t = i / 8;
                const px = -54 + 114 * t;
                const py = -2 + 4 * 30 * t * (1 - t);
                return <ellipse key={i} cx={px} cy={py} rx={7} ry={5} fill={C.goldLight} stroke={C.goldDark} strokeWidth={2.5} />;
              })}
              <circle cx={3} cy={36} r={13} fill={C.turquoise} stroke={C.outline} strokeWidth={STROKE * 0.8} />
            </g>
          ) : null}
        </g>

        {/* tête */}
        <g transform={`translate(4,${-294 + breathe}) rotate(${head + headShake})`}>
          <rect x={-16} y={-20} width={34} height={30} rx={10} fill={C.skinYossefShade} stroke={C.outline} strokeWidth={STROKE} />
          <g transform="translate(4,-62)">
            {/* oreille */}
            <ellipse cx={-54} cy={6} rx={12} ry={16} fill={C.skinYossef} stroke={C.outline} strokeWidth={STROKE} />
            {/* visage */}
            <ellipse cx={0} cy={0} rx={62} ry={64} fill={C.skinYossef} stroke={C.outline} strokeWidth={STROKE} />
            <ellipse cx={30} cy={22} rx={15} ry={9} fill="#F08A6E" opacity={0.45} />
            {/* cheveux courts et bouclés, fraîchement coupés */}
            <path
              d="M -62,4 C -74,-40 -52,-78 -8,-80 C 30,-82 58,-62 62,-28 C 50,-44 34,-50 14,-46 C -6,-42 -22,-34 -34,-18 C -40,-8 -40,6 -44,18 C -54,18 -60,12 -62,4 Z"
              fill={C.hair}
              stroke={C.outline}
              strokeWidth={STROKE}
              strokeLinejoin="round"
            />
            {[[-50, -52], [-30, -70], [-6, -78], [20, -76], [42, -64], [56, -44]].map(([cx, cy], i) => (
              <circle key={i} cx={cx} cy={cy} r={13} fill={C.hair} stroke={C.outline} strokeWidth={STROKE * 0.8} />
            ))}
            <path d="M -52,-50 Q -30,-74 -4,-74 Q 30,-74 52,-46" fill="none" stroke={C.hair} strokeWidth={22} strokeLinecap="round" />
            {/* sourcils */}
            <path d={`M -4,${-22 - (mood === 'worried' ? 3 : 0)} Q 10,-30 24,-25`} fill="none" stroke={C.hair} strokeWidth={6} strokeLinecap="round" />
            <path d="M 38,-25 Q 48,-30 56,-23" fill="none" stroke={C.hair} strokeWidth={6} strokeLinecap="round" />
            <Eye cx={12} cy={-4} rx={13} ry={16} open={eyeOpen} lookX={lookX} lookY={lookY} uid="yo-l" />
            <Eye cx={46} cy={-4} rx={10} ry={15} open={eyeOpen} lookX={lookX} lookY={lookY} uid="yo-r" />
            {prisoner ? <path d="M -6,34 Q 22,66 56,30 Q 50,52 26,58 Q 4,56 -6,34 Z" fill={C.hair} opacity={0.35} /> : null}
            {/* nez */}
            <path d="M 34,6 Q 46,16 34,22" fill="none" stroke={C.skinYossefShade} strokeWidth={5} strokeLinecap="round" />
            <g transform="translate(28,38)">
              <Mouth open={mouth} w={15} frame={frame} uid="yo" mood={mood} />
            </g>
          </g>
        </g>

        {/* bras proche (devant le corps) */}
        <Arm shoulder={[-36, -268 + breathe]} upper={nearArm[0] + swing * 0.6} fore={nearArm[1]} upperLen={66} foreLen={62} width={27} skin={C.skinYossef} sleeve={cloth} band={royal ? C.gold : undefined}>
          {ring ? <g transform="translate(-6,10)"><circle r={9} fill="none" stroke={C.outline} strokeWidth={9} /><circle r={9} fill="none" stroke={C.gold} strokeWidth={5} /><circle cy={-9} r={6} fill={C.lapis} stroke={C.outline} strokeWidth={2.5} /></g> : null}
          {held}
        </Arm>
      </g>
    </g>
  );
};
