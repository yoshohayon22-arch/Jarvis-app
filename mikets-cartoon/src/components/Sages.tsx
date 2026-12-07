import React from 'react';
import {C, STROKE} from '../theme';
import {blink, wiggle} from '../lib/anim';
import {Eye, Mouth} from './Face';

/**
 * Les deux sages du Midrach qui débattent du mot « Avrekh » (dans le médaillon de Rachi).
 * 0 = Rabbi Yehouda : barbe brune grisonnante, enthousiaste.
 * 1 = Rabbi Yossé ben Dourmaskit : longue barbe blanche, sourcils froncés, lève les yeux au ciel.
 */
export const SageBust: React.FC<{who: 0 | 1; frame: number; open: number; speaking: boolean; listening?: boolean}> = ({who, frame, open, speaking, listening = false}) => {
  const yehouda = who === 0;
  const skin = yehouda ? '#E8B48A' : '#EFC3A0';
  const shade = yehouda ? '#D0966A' : '#DCA580';
  const beard = yehouda ? '#8A6A55' : '#F6F4EE';
  const beardLine = yehouda ? '#5E4636' : '#A79A8A';
  const robe = yehouda ? '#3E8A5E' : '#8A4E7A';
  const robeDark = yehouda ? '#2C6A46' : '#6A3A5E';
  const nod = speaking ? wiggle(frame, 1.8, who * 3 + 1) * 3.5 : listening ? wiggle(frame, 0.6, who) * 1.5 : 0;
  const eyeOpen = blink(frame, 11 + who * 4, 95);
  // Rabbi Yossé lève les yeux au ciel quand il répond.
  const roll = !yehouda && speaking ? Math.max(0, Math.sin(frame * 0.05)) : 0;
  const lookX = yehouda ? 0.6 : -0.6;
  const brow = yehouda ? (speaking ? Math.max(0, wiggle(frame, 0.8, 2)) * 10 : 2) : 0;
  const gesture = speaking ? wiggle(frame, 2.4, who + 7) : 0;
  return (
    <g>
      {/* robe + châle rayé */}
      <path d="M -230,300 C -220,150 -160,84 -90,72 Q 0,52 90,72 C 160,84 220,150 230,300 Z" fill={robe} stroke={C.outline} strokeWidth={STROKE * 1.2} />
      <path d="M -150,300 L -110,92 L -76,80 L -110,300 Z M 150,300 L 110,92 L 76,80 L 110,300 Z" fill={C.cream} stroke={C.outline} strokeWidth={STROKE * 0.8} strokeLinejoin="round" />
      <path d="M -136,230 L -100,228 M 136,230 L 100,228" stroke={C.lapis} strokeWidth={8} />
      <path d="M -90,72 Q 0,160 90,72 Q 0,108 -90,72 Z" fill={robeDark} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
      <g transform={`rotate(${nod} 0 60)`}>
        <ellipse cx={0} cy={-66} rx={96} ry={104} fill={skin} stroke={C.outline} strokeWidth={STROKE * 1.1} />
        {/* barbe */}
        {yehouda ? (
          <path d="M -98,-40 C -112,30 -80,110 0,124 C 80,110 112,30 98,-40 C 84,-4 50,6 0,6 C -50,6 -84,-4 -98,-40 Z" fill={beard} stroke={beardLine} strokeWidth={STROKE} strokeLinejoin="round" />
        ) : (
          <path d="M -100,-44 C -126,20 -110,110 -70,170 C -44,210 -16,236 0,250 C 16,236 44,210 70,170 C 110,110 126,20 100,-44 C 88,-6 56,6 0,6 C -56,6 -88,-6 -100,-44 Z" fill={beard} stroke={beardLine} strokeWidth={STROKE} strokeLinejoin="round" />
        )}
        <path d={yehouda ? 'M -40,70 Q -30,90 -16,100 M 40,70 Q 30,90 16,100' : 'M -50,110 Q -34,160 -16,200 M 50,110 Q 34,160 16,200 M 0,130 L 0,220'} fill="none" stroke={beardLine} strokeWidth={4} strokeLinecap="round" opacity={0.6} />
        <circle cx={-56} cy={-34} r={20} fill="#F29A86" opacity={0.5} />
        <circle cx={56} cy={-34} r={20} fill="#F29A86" opacity={0.5} />
        <g transform="translate(0,32)">
          <Mouth open={open} w={22} frame={frame} uid={`sage${who}`} mood={yehouda ? 'smile' : 'neutral'} />
        </g>
        <path d="M 0,-6 C -20,-18 -56,-10 -70,16 C -48,28 -20,24 0,10 C 20,24 48,28 70,16 C 56,-10 20,-18 0,-6 Z" fill={beard} stroke={beardLine} strokeWidth={STROKE * 0.8} strokeLinejoin="round" />
        <ellipse cx={0} cy={-30} rx={20} ry={18} fill={shade} stroke={C.outline} strokeWidth={STROKE * 0.8} />
        <Eye cx={-40} cy={-80} rx={15} ry={15} open={eyeOpen} lookX={lookX * (1 - roll)} lookY={-roll} uid={`sg${who}-l`} />
        <Eye cx={40} cy={-80} rx={15} ry={15} open={eyeOpen} lookX={lookX * (1 - roll)} lookY={-roll} uid={`sg${who}-r`} />
        {/* sourcils : joyeux (Yehouda) ou froncés (Yossé) */}
        <g transform={`translate(-42,${-112 - brow}) rotate(${yehouda ? -14 : 16})`}>
          <rect x={-24} y={-8} width={48} height={16} rx={8} fill={yehouda ? '#5E4636' : '#F6F4EE'} stroke={beardLine} strokeWidth={3} />
        </g>
        <g transform={`translate(42,${-112 - brow}) rotate(${yehouda ? 14 : -16})`}>
          <rect x={-24} y={-8} width={48} height={16} rx={8} fill={yehouda ? '#5E4636' : '#F6F4EE'} stroke={beardLine} strokeWidth={3} />
        </g>
        {/* coiffe : turban clair (Yehouda), haut bonnet sombre (Yossé) */}
        {yehouda ? (
          <g>
            <path d="M -108,-116 C -120,-220 -40,-240 0,-238 C 60,-236 122,-210 108,-116 Q 0,-150 -108,-116 Z" fill="#F3E6C8" stroke={C.outline} strokeWidth={STROKE * 1.1} strokeLinejoin="round" />
            <path d="M -100,-150 Q 0,-200 100,-160 M -90,-190 Q 10,-230 90,-196" fill="none" stroke="#D9C59A" strokeWidth={9} strokeLinecap="round" />
          </g>
        ) : (
          <g>
            <path d="M -98,-118 L -80,-262 Q 0,-286 80,-262 L 98,-118 Q 0,-146 -98,-118 Z" fill="#3B3352" stroke={C.outline} strokeWidth={STROKE * 1.1} strokeLinejoin="round" />
            <path d="M -102,-116 Q 0,-148 102,-116 L 100,-96 Q 0,-128 -100,-96 Z" fill={C.gold} stroke={C.outline} strokeWidth={STROKE * 0.8} strokeLinejoin="round" />
          </g>
        )}
      </g>
      {/* main qui accompagne la parole */}
      <g transform={`translate(${yehouda ? 150 : -150},${170 - (speaking ? 60 + gesture * 26 : 0)}) rotate(${(yehouda ? 1 : -1) * (speaking ? 20 + gesture * 14 : 0)})`}>
        <path d="M -34,70 Q -40,0 0,-6 Q 38,0 36,70 Z" fill={robe} stroke={C.outline} strokeWidth={STROKE} strokeLinejoin="round" />
        <circle cx={0} cy={-12} r={28} fill={skin} stroke={C.outline} strokeWidth={STROKE} />
        {speaking && yehouda ? <rect x={-6} y={-70} width={12} height={46} rx={6} fill={skin} stroke={C.outline} strokeWidth={STROKE * 0.8} /> : null}
      </g>
    </g>
  );
};
