import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { api } from '../api';
import { fullDate, timeAgo } from '../format';
import { useHouse } from '../house/house-context';
import { ErrorNotice } from '../house/house-layout';
import { useAsync } from '../use-async';
import { Markdown } from './markdown';
import styles from './wiki.module.css';

export function WikiHistory() {
  const { slug = '' } = useParams();
  const { who } = useHouse();
  const [params, setParams] = useSearchParams();
  const selectedId = Number(params.get('rev')) || null;

  const [state] = useAsync(
    () => Promise.all([api.getPage(slug), api.listRevisions(slug)]),
    [slug],
  );

  if (state.status === 'loading') return <p className="muted">Loading…</p>;
  if (state.status === 'error') return <ErrorNotice error={state.error} />;
  const [page, revisions] = state.value;

  return (
    <div>
      <div className={styles.pageHeader}>
        <h1 className={styles.title}>History: {page?.title ?? slug}</h1>
        <div className={styles.actions}>
          <Link className="btn" to={`/house/wiki/${slug}`}>
            Back to page
          </Link>
        </div>
      </div>

      {revisions.length === 0 ? (
        <p className="muted">No history yet.</p>
      ) : (
        <div className={styles.historyGrid}>
          <ol className={styles.revisions}>
            {revisions.map((r) => (
              <li key={r.id}>
                <button
                  aria-current={r.id === selectedId}
                  onClick={() => setParams({ rev: String(r.id) })}
                >
                  <span>
                    v{r.version}
                    {r.version === page?.version && <span className={styles.badge}>current</span>}
                  </span>
                  <span className={styles.revMeta} title={fullDate(r.editedAt)}>
                    {who(r.editedBy)} · {timeAgo(r.editedAt)}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <div>
            {selectedId ? (
              <RevisionView
                key={selectedId}
                slug={slug}
                id={selectedId}
                currentVersion={page?.version ?? 0}
              />
            ) : (
              <p className="muted">Pick a version to see it.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function RevisionView({ slug, id, currentVersion }: { slug: string; id: number; currentVersion: number }) {
  const navigate = useNavigate();
  const { refreshPages, who } = useHouse();
  const [state] = useAsync(() => api.getRevision(slug, id), [slug, id]);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<unknown>(null);

  if (state.status === 'loading') return <p className="muted">Loading…</p>;
  if (state.status === 'error') return <ErrorNotice error={state.error} />;
  const rev = state.value;

  const restore = async () => {
    setRestoring(true);
    setError(null);
    try {
      await api.savePage(slug, { title: rev.title, body: rev.body, baseVersion: currentVersion });
      await refreshPages();
      navigate(`/house/wiki/${slug}`);
    } catch (e) {
      setError(e);
      setRestoring(false);
    }
  };

  return (
    <div className={styles.revision}>
      <div className={styles.revisionHeader}>
        <span>
          Version {rev.version} by <b>{who(rev.editedBy)}</b>, {fullDate(rev.editedAt)}
        </span>
        {rev.version !== currentVersion && (
          <button className="btn" onClick={restore} disabled={restoring}>
            {restoring ? 'Restoring…' : 'Restore this version'}
          </button>
        )}
      </div>
      {error !== null && <ErrorNotice error={error} />}
      <h2 className={styles.revisionTitle}>{rev.title}</h2>
      <Markdown source={rev.body} />
    </div>
  );
}
