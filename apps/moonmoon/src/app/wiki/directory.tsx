import { NavLink, Outlet } from 'react-router-dom';

import { useHouse } from '../house/house-context';
import styles from './wiki.module.css';

/** Everything in the house site: its pages, its images and (for admins) its people. */
export function Directory() {
  const { isAdmin } = useHouse();
  return (
    <div>
      <h1 className={styles.title}>Directory</h1>
      <nav className={styles.sections} aria-label="Directory">
        <NavLink to="/house/wiki" end>
          Pages
        </NavLink>
        <NavLink to="/house/images">Images</NavLink>
        {isAdmin && <NavLink to="/house/people">People</NavLink>}
      </nav>
      <Outlet />
    </div>
  );
}
