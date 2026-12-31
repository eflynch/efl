import { Link, NavLink, Outlet } from 'react-router-dom';

import { isSessionExpired } from '../api';
import { who } from '../format';
import { Moons } from '../moons';
import { HouseProvider, useHouse } from './house-context';
import styles from './house.module.css';

export function HouseLayout() {
  return (
    <HouseProvider>
      <Header />
      <main className={styles.main}>
        <SessionGuard />
      </main>
    </HouseProvider>
  );
}

function Header() {
  const { email, isAdmin } = useHouse();
  return (
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <Link to="/house" className={styles.brand}>
          <Moons size={18} className={styles.mark} />
          Moon Moon Farm
        </Link>
        <nav className={styles.nav}>
          <NavLink to="/house" end>
            House
          </NavLink>
          <NavLink to="/house/wiki">Wiki</NavLink>
          <NavLink to="/house/images">Images</NavLink>
          {isAdmin && <NavLink to="/house/people">People</NavLink>}
        </nav>
        <div className={styles.user}>
          {email && <span title={email}>{who(email)}</span>}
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
