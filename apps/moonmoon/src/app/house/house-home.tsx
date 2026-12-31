import { Link, useNavigate } from 'react-router-dom'

import { HOME_SLUG } from '../../shared/wiki'
import { ComingUp } from '../calendar/calendar'
import { fullDate, timeAgo } from '../format'
import { PageView } from '../wiki/wiki-page'
import { useHouse } from './house-context'
import { UsernamePrompt } from './username'
import styles from './house.module.css'

export function HouseHome() {
  return (
    <>
      <UsernamePrompt />
      <div className={styles.homeGrid}>
        <PageView slug="home" />
        <aside className={styles.sidebar}>
          <ComingUp
            className={styles.comingUp}
            listClassName={styles.recent}
            metaClassName={styles.recentMeta}
          />
          <RecentChanges limit={20} />
          <div className={styles.sidebarActions}>
            <Link className="btn" to="/house/wiki">
              All pages
            </Link>
            <WanderButton />
          </div>
        </aside>
      </div>
    </>
  )
}

/** Opens a random wiki page. */
function WanderButton() {
  const { pages } = useHouse()
  const navigate = useNavigate()
  const elsewhere = (pages ?? []).filter((p) => p.slug !== HOME_SLUG)
  return (
    <button
      className="btn"
      title="Open a random page"
      disabled={elsewhere.length === 0}
      onClick={() => navigate(`/house/wiki/${elsewhere[Math.floor(Math.random() * elsewhere.length)].slug}`)}
    >
      Wander
    </button>
  )
}

export function RecentChanges({ limit }: { limit: number }) {
  const { pages, who } = useHouse()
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
  )
}
