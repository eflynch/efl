import { Link } from 'react-router-dom';

import { fullDate, timeAgo, who } from '../format';
import { PageView } from '../wiki/wiki-page';
import { useHouse } from './house-context';
import styles from './house.module.css';

export function HouseHome() {
  return (
    <div className={styles.homeGrid}>
      <PageView slug="home" />
      <aside className={styles.sidebar}>
        <RecentChanges limit={20} />
        <div className={styles.sidebarActions}>
          <Link className="btn" to="/house/wiki">
            All pages
          </Link>
        </div>
      </aside>
    </div>
  );
}

export function RecentChanges({ limit }: { limit: number }) {
  const { pages } = useHouse();
  return (
    <section>
      <h2>Recent changes</h2>
      {pages === null ? (
        <p className="muted">Loading…</p>
      ) : (
        <ul className={styles.recent}>
          {pages.slice(0, limit).map((p) => (
            <li key={p.slug}>
              <Link to={`/house/wiki/${p.slug}`}>{p.title}</Link>
              <span className={styles.recentMeta} title={fullDate(p.updatedAt)}>
                {who(p.updatedBy)} · {timeAgo(p.updatedAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
