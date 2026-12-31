import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import type { ImageInfo } from '../../shared/images';
import { api } from '../api';
import { fullDate, timeAgo } from '../format';
import { useHouse } from '../house/house-context';
import { ErrorNotice } from '../house/house-layout';
import { useAsync } from '../use-async';
import styles from './wiki.module.css';

const fileSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

const PAGE_SIZE = 60;

/** Every uploaded image, where it's used, and a way to delete it. */
export function Images() {
  const { who } = useHouse();
  const [state] = useAsync(api.listImages, []);
  const [deleted, setDeleted] = useState<ReadonlySet<string>>(new Set());
  const [query, setQuery] = useState('');
  const [unusedOnly, setUnusedOnly] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [open, setOpen] = useState<ImageInfo | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<unknown>(null);

  if (state.status === 'loading') return <p className="muted">Loading…</p>;
  if (state.status === 'error') return <ErrorNotice error={state.error} />;
  const images = state.value.filter((i) => !deleted.has(i.key));
  const unusedCount = images.filter((i) => i.usedOn.length === 0).length;
  const q = query.trim().toLowerCase();
  const matches = images.filter(
    (i) =>
      (!unusedOnly || i.usedOn.length === 0) &&
      (!q ||
        i.usedOn.some((p) => p.title.toLowerCase().includes(q)) ||
        (i.uploadedBy && who(i.uploadedBy).toLowerCase().includes(q))),
  );

  const remove = async ({ key, usedOn }: ImageInfo) => {
    const warning = usedOn.length
      ? `This image is used on ${usedOn.map((p) => p.title).join(', ')} and will show as broken there. `
      : '';
    if (!window.confirm(`${warning}Delete this image for good? This can’t be undone.`)) return;
    setDeleting(true);
    setError(null);
    try {
      await api.deleteImage(key);
      setDeleted((d) => new Set(d).add(key));
      setOpen(null);
    } catch (e) {
      setError(e);
    }
    setDeleting(false);
  };

  return (
    <div>
      <p className={styles.meta}>Pictures added to wiki pages. To add one, edit a page.</p>
      {images.length === 0 ? (
        <p className="muted">No images yet.</p>
      ) : (
        <>
          <div className={styles.imageFilters}>
            <input
              className="input"
              type="search"
              placeholder="Find by page or person…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(PAGE_SIZE);
              }}
              aria-label="Find images by page or person"
            />
            <label>
              <input
                type="checkbox"
                checked={unusedOnly}
                onChange={(e) => {
                  setUnusedOnly(e.target.checked);
                  setLimit(PAGE_SIZE);
                }}
              />{' '}
              Not used on any page ({unusedCount})
            </label>
          </div>
          {matches.length === 0 && <p className="muted">No images match.</p>}
          <ul className={styles.imageGrid}>
            {matches.slice(0, limit).map((image) => (
              <li key={image.key}>
                <button
                  onClick={() => {
                    setError(null);
                    setOpen(image);
                  }}
                  aria-label={`Image from ${fullDate(image.uploadedAt)}, ${
                    image.usedOn.map((p) => p.title).join(', ') || 'not used on any page'
                  }`}
                >
                  <img src={image.url} alt="" loading="lazy" />
                </button>
              </li>
            ))}
          </ul>
          {matches.length > limit && (
            <button className="btn" style={{ marginTop: 16 }} onClick={() => setLimit(limit + PAGE_SIZE)}>
              Show more ({matches.length - limit} left)
            </button>
          )}
        </>
      )}
      {open && (
        <ImageDialog
          image={open}
          error={error}
          deleting={deleting}
          onDelete={() => remove(open)}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

function ImageDialog({
  image,
  error,
  deleting,
  onDelete,
  onClose,
}: {
  image: ImageInfo;
  error: unknown;
  deleting: boolean;
  onDelete: () => void;
  onClose: () => void;
}) {
  const { who } = useHouse();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className={styles.imageDialog}
      aria-label="Image details"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className={styles.imageDetails}>
        <img src={image.url} alt="" />
        <span className="muted" title={fullDate(image.uploadedAt)}>
          {image.uploadedBy && `${who(image.uploadedBy)} · `}
          {timeAgo(image.uploadedAt)} · {fileSize(image.size)}
        </span>
        <span>
          {image.usedOn.length === 0
            ? 'Not used on any page'
            : image.usedOn.map((p, i) => (
                <span key={p.slug}>
                  {i === 0 ? 'Used on ' : ', '}
                  <Link to={`/house/wiki/${p.slug}`}>{p.title}</Link>
                </span>
              ))}
        </span>
        {error !== null && <ErrorNotice error={error} />}
        <div className={styles.actions}>
          <button className="btn" onClick={onClose}>
            Close
          </button>
          <a className="btn" href={image.url} target="_blank" rel="noopener noreferrer">
            Full size
          </a>
          <button className="btn btn-danger" onClick={onDelete} disabled={deleting}>
            {deleting ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
    </dialog>
  );
}
