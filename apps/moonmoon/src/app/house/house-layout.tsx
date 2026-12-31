import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';

import { isSessionExpired } from '../api';
import { HowlingMoons } from '../moon/howling-moons';
import { Breadcrumbs } from '../wiki/breadcrumbs';
import { HouseProvider, useHouse } from './house-context';
import styles from './house.module.css';

export function HouseLayout() {
  return (
    <HouseProvider>
      <Header />
      <main className={styles.main}>
        <Breadcrumbs />
        <SessionGuard />
      </main>
      <footer className={styles.footer}>
        <Link to="/house/wiki">Directory</Link>
        <Link to="/house/username">Your username</Link>
      </footer>
    </HouseProvider>
  );
}

function Header() {
  const { email, links, who } = useHouse();
  const { pathname } = useLocation();
  // The home page is itself a wiki page.
  const onWikiPage = pathname === '/house' || pathname.startsWith('/house/wiki/');
  return (
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <div className={styles.mark}>
          <HowlingMoons size={24} down />
        </div>
        <Link to="/house" className={styles.brand}>
          Moon Moon Farm
        </Link>
        <nav className={styles.nav}>
          <Link to="/house" aria-current={onWikiPage ? 'page' : undefined}>
            Wiki
          </Link>
          <NavLink to="/house/calendar">Calendar</NavLink>
          {links.map(({ label, url }) => (
            <a key={label} href={url} target="_blank" rel="noopener noreferrer">
              {label}
              <span className={styles.external}> ↗</span>
            </a>
          ))}
        </nav>
        <div className={styles.user}>
          {email && <span title={email}>
              <Link to="/house/username">{who(email)}</Link>
            </span>}
          <a href="/cdn-cgi/access/logout">Sign out</a>
        </div>
      </div>
    </header>
  );
}

function SessionGuard() {
  const { error } = useHouse();
  return isSessionExpired(error) ? <SessionExpired /> : <Outlet />;
}

export function SessionExpired() {
  return (
    <div className="notice">
      Your sign-in has expired.{' '}
      <a href={window.location.pathname}>Reload the page to sign in again.</a>
    </div>
  );
}

/** Shows an API error, with a sign-in prompt if the session has expired. */
export function ErrorNotice({ error }: { error: unknown }) {
  if (isSessionExpired(error)) return <SessionExpired />;
  return (
    <div className="notice notice-danger">
      {error instanceof Error ? error.message : 'Something went wrong.'}
    </div>
  );
}
