import { useRef, useState, type ReactNode } from 'react';

import styles from './moon.module.css';

interface Howl {
  id: number;
  text: string;
  tilt: number;
}

const MAX_AT_ONCE = 8;

/** Click the moon to howl at it. Louder when it's full. */
export function HowlButton({
  loud = false,
  down = false,
  label = 'Howl at the moon',
  children,
}: {
  loud?: boolean;
  /** Send howls downwards, for a moon at the top of the screen. */
  down?: boolean;
  label?: string;
  children: ReactNode;
}) {
  const [howls, setHowls] = useState<Howl[]>([]);
  const nextId = useRef(0);

  const howl = () => {
    const id = nextId.current++;
    const text = `${loud ? 'AW' : 'aw'}${(loud ? 'O' : 'o').repeat((loud ? 5 : 2) + Math.floor(Math.random() * 4))}`;
    setHowls((h) => [...h.slice(1 - MAX_AT_ONCE), { id, text, tilt: (down ? Math.random() * 20 : Math.random() * 40 - 20) }]);
    setTimeout(() => setHowls((h) => h.filter((x) => x.id !== id)), 1800);
  };

  return (
    <button type="button" className={styles.howler} onClick={howl} aria-label={label}>
      {children}
      {howls.map((h) => (
        <span
          key={h.id}
          className={`${styles.howl} ${down ? styles.down : ''}`}
          style={{ '--tilt': `${h.tilt}deg`, '--drift': `${h.tilt}px` } as React.CSSProperties}
          aria-hidden="true"
        >
          {h.text}
        </span>
      ))}
    </button>
  );
}
