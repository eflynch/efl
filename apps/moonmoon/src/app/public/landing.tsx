import { HowlingMoons } from '../moon/howling-moons';
import styles from './landing.module.css';

export function Landing() {
  return (
    <main className={styles.page}>
      <div className={styles.stars} aria-hidden="true" />
      <HowlingMoons size={56} />
      <h1 className={styles.title}>Moon Moon Farm</h1>
      <p className={styles.tagline}>A housing co-op.</p>
      {/* A real link (not client-side routing) so the request goes through Cloudflare Access. */}
      <a className={styles.signIn} href="/house">
        Housemates: sign in →
      </a>
    </main>
  );
}
