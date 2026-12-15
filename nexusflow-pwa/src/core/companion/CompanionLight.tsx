import React, { useId } from 'react';

export type CompanionMood = 'rest' | 'listening' | 'thinking' | 'speaking';

interface CompanionLightProps {
  /** Seitenlänge des umgebenden SVG-Felds (viewBox 0 0 box box) */
  box: number;
  /** Eckpunkte des Sechsecks im selben Feld, Form "x,y x,y …" */
  points: string;
  mood: CompanionMood;
  /** Bewegung an (Einstellung „Bewegung“); ohne sie bleibt das Licht stehen */
  motion: boolean;
}

/** Fließende Farben je Stimmung: Petrol ist Gisela, Gold heißt „denkt nach“. */
const PALETTE: Record<CompanionMood, { a: string; b: string; c: string; d: string; glow: number }> = {
  rest: { a: '#14B8A6', b: '#0F6F86', c: '#E5A93C', d: '#B8E4D8', glow: 0.78 },
  listening: { a: '#2DD4BF', b: '#14B8A6', c: '#B8E4D8', d: '#E5A93C', glow: 1 },
  thinking: { a: '#E5A93C', b: '#0F6F86', c: '#14B8A6', d: '#F4D08A', glow: 0.92 },
  speaking: { a: '#14B8A6', b: '#2DD4BF', c: '#E5A93C', d: '#B8E4D8', glow: 0.95 }
};

/**
 * Gisela als lebendiges Licht: keine Figur, nur Farben, die im Sechseck fließen.
 * In Ruhe langsam, beim Zuhören schnell und hell, beim Nachdenken golden kreisend.
 * Ohne Bewegung (Einstellung oder Systemwunsch) bleibt ein ruhiges Farbbild.
 */
export const CompanionLight: React.FC<CompanionLightProps> = ({ box, points, mood, motion }) => {
  const id = useId().replace(/:/g, '');
  const clipId = `gl-clip-${id}`;
  const blurId = `gl-blur-${id}`;
  const p = PALETTE[mood];
  const s = (n: number) => (box * n) / 100;
  const moving = motion ? `gl-move gl-${mood}` : '';
  const clipPath = `M${points.trim().split(/\s+/).join(' L')} Z`;

  return (
    <g data-companion-light={mood} pointer-events="none">
      <defs>
        <clipPath id={clipId}>
          <path d={clipPath} />
        </clipPath>
        <filter id={blurId} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation={s(9)} />
        </filter>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <rect width={box} height={box} fill="#02131A" />
        <g className={moving} filter={`url(#${blurId})`} opacity={p.glow}>
          <circle className="gl-w1" cx={s(32)} cy={s(70)} r={s(30)} fill={p.a} />
          <circle className="gl-w2" cx={s(74)} cy={s(40)} r={s(25)} fill={p.b} />
          <circle className="gl-w3" cx={s(60)} cy={s(78)} r={s(17)} fill={p.c} />
          <circle className="gl-w2" cx={s(38)} cy={s(30)} r={s(13)} fill={p.d} opacity={0.7} />
        </g>
      </g>
    </g>
  );
};
