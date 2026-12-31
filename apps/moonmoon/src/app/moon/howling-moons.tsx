import { useState } from 'react';

import { HowlButton } from './howl';
import styles from './moon.module.css';
import { moonPhase } from './moon-phase';

const R = 28;

/**
 * The Moon Moon Farm mark: the moon as it looks tonight (from the northern
 * hemisphere), twice. Click to howl; `down` sends howls downwards.
 */
export function HowlingMoons({ size, down }: { size: number; down?: boolean }) {
  const [{ angle, name, isFull }] = useState(() => moonPhase());
  const waning = angle > 180;
  const lit = waning ? 360 - angle : angle;
  // The lit half's outer edge, then back along the shadow's curved edge.
  const rx = Math.abs(Math.cos((lit * Math.PI) / 180)) * R;
  const shape = `M0 ${-R} A${R} ${R} 0 0 1 0 ${R} A${rx} ${R} 0 0 ${lit < 90 ? 0 : 1} 0 ${-R} Z`;
  const moon = (
    <>
      <circle r={R} fill="currentColor" opacity="0.18" />
      <path d={shape} fill="currentColor" transform={waning ? 'scale(-1 1)' : undefined} />
    </>
  );
  return (
    <HowlButton loud={isFull} down={down} label={`Howl at the moon (${name.toLowerCase()})`}>
      <svg className={styles.moons} width={(size * 124) / 60} height={size} viewBox="-30 -30 124 60" aria-hidden="true">
        {moon}
        <g transform="translate(64 0)" opacity="0.7">
          {moon}
        </g>
      </svg>
    </HowlButton>
  );
}
