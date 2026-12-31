import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

import { HOME_SLUG, titleFromSlug } from '../../shared/wiki';
import { useHouse } from '../house/house-context';
import { followTrail, pageFromPath } from './trail';
import { wikiPath } from './wiki-links';
import styles from './wiki.module.css';

const MAX_SHOWN = 5;
const VIEW_LABELS = { edit: 'Edit', history: 'History' };

/** Where you are, by the links you followed. Lives in the layout so it sees every navigation. */
export function Breadcrumbs() {
  const { pathname } = useLocation();
  const { pages, pageExists } = useHouse();
  const [state, setState] = useState(() => ({ pathname, trail: followTrail([HOME_SLUG], pathname) }));
  if (state.pathname !== pathname) setState({ pathname, trail: followTrail(state.trail, pathname) });

  const here = pageFromPath(pathname);
  // Drop pages that have since been deleted, or were never created.
  const trail = state.trail.filter((slug) => slug === here?.slug || slug === HOME_SLUG || pageExists(slug));
  if (!here || (trail.length < 2 && !here.view)) return null;

  const title = (slug: string) => pages?.find((p) => p.slug === slug)?.title ?? titleFromSlug(slug);
  const hidden = Math.max(0, trail.length - MAX_SHOWN);
  const shown = [trail[0], ...trail.slice(1 + hidden)];

  return (
    <nav className={styles.breadcrumbs} aria-label="Breadcrumbs">
      <ol>
        {shown.map((slug, i) => (
          <li key={slug}>
            {hidden > 0 && i === 1 && <span className={styles.skipped}>…</span>}
            {slug === here.slug && !here.view ? (
              <span aria-current="page">{title(slug)}</span>
            ) : (
              <Link to={slug === HOME_SLUG ? '/house' : wikiPath(slug)}>{title(slug)}</Link>
            )}
          </li>
        ))}
        {here.view && (
          <li>
            <span aria-current="page">{VIEW_LABELS[here.view]}</span>
          </li>
        )}
      </ol>
    </nav>
  );
}
