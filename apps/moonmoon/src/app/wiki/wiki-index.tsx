import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { slugify } from '../../shared/wiki';
import { api } from '../api';
import { fullDate, timeAgo, who } from '../format';
import { useHouse } from '../house/house-context';
import { useAsync } from '../use-async';
import styles from './wiki.module.css';

export function WikiIndex() {
  const { pages } = useHouse();
  const [deleted] = useAsync(api.listDeletedPages, []);
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [newTitle, setNewTitle] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (pages ?? [])
      .filter((p) => !q || p.title.toLowerCase().includes(q) || p.slug.includes(q))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [pages, query]);

  const newSlug = slugify(newTitle);
  const create = (e: FormEvent) => {
    e.preventDefault();
    if (!newSlug) return;
    const exists = pages?.some((p) => p.slug === newSlug);
    navigate(`/house/wiki/${newSlug}${exists ? '' : '/edit'}`, { state: { title: newTitle.trim() } });
  };

  return (
    <div>
      <div className={styles.pageHeader}>
        <h1 className={styles.title}>Wiki</h1>
      </div>

      <div className={styles.indexTools}>
        <input
          className="input"
          type="search"
          placeholder="Find a page…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Find a page"
        />
        <form className={styles.newPage} onSubmit={create}>
          <input
            className="input"
            placeholder="New page title"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            aria-label="New page title"
          />
          <button className="btn btn-primary" disabled={!newSlug}>
            Create
          </button>
        </form>
      </div>

      {pages === null ? (
        <p className="muted">Loading…</p>
      ) : filtered.length === 0 ? (
        <p className="muted">No pages match “{query}”.</p>
      ) : (
        <ul className={styles.pageList}>
          {filtered.map((p) => (
            <li key={p.slug}>
              <Link to={`/house/wiki/${p.slug}`}>{p.title}</Link>
              <span className="muted" title={fullDate(p.updatedAt)}>
                {who(p.updatedBy)} · {timeAgo(p.updatedAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="muted" style={{ marginTop: 24, fontSize: 14 }}>
        {pages?.length ?? 0} pages
      </p>

      {deleted.status === 'ready' && deleted.value.length > 0 && (
        <details>
          <summary className="muted">Deleted pages ({deleted.value.length})</summary>
          <p className="muted">Open one to see its old versions and restore it.</p>
          <ul className={styles.pageList}>
            {deleted.value.map((p) => (
              <li key={p.slug}>
                <Link to={`/house/wiki/${p.slug}/history`}>{p.title}</Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
