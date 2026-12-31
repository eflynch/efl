import { HowlingMoons } from '../moon/howling-moons';
import styles from './landing.module.css';

export function Landing() {
  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div className={styles.stars} aria-hidden="true" />
        <HowlingMoons size={56} />
        <h1 className={styles.title}>Moon Moon Farm</h1>
        <p className={styles.tagline}>A housing co-op.</p>
      </header>

      <main className={styles.main}>
        <section>
          <h2>About us</h2>
          <p>
            Moon Moon Farm is a cooperative household: we share meals, chores, a garden, and
            decisions. {/* TODO: replace with the house's own words. */}
          </p>
        </section>

        <section>
          <h2>Get in touch</h2>
          <p>
            Interested in living here or visiting? {/* TODO: add contact details. */}
            Ask a housemate.
          </p>
        </section>
      </main>

      <footer className={styles.footer}>
        {/* A real link (not client-side routing) so the request goes through Cloudflare Access. */}
        <a className="btn" href="/house">
          Housemates: sign in →
        </a>
      </footer>
    </div>
  );
}
