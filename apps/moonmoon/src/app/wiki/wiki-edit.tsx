import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';

import { IMAGE_TOO_BIG, IMAGE_TYPES, MAX_IMAGE_BYTES, UNSUPPORTED_IMAGE } from '../../shared/images';
import { titleFromSlug, type Page } from '../../shared/wiki';
import { api, ApiError, ConflictError } from '../api';
import { who } from '../format';
import { useHouse } from '../house/house-context';
import { ErrorNotice } from '../house/house-layout';
import { useAsync } from '../use-async';
import { Markdown } from './markdown';
import styles from './wiki.module.css';

export function WikiEdit() {
  const { slug = '' } = useParams();
  const [state] = useAsync(() => api.getPage(slug), [slug]);

  if (state.status === 'loading') return <p className="muted">Loading…</p>;
  if (state.status === 'error') return <ErrorNotice error={state.error} />;
  // Remount the editor per page so its draft state starts fresh.
  return <Editor key={slug} slug={slug} page={state.value} />;
}

function Editor({ slug, page }: { slug: string; page: Page | null }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { refreshPages } = useHouse();

  const suggestedTitle = (location.state as { title?: string } | null)?.title;
  const [title, setTitle] = useState(page?.title ?? suggestedTitle ?? titleFromSlug(slug));
  const [body, setBody] = useState(page?.body ?? '');
  const [baseVersion, setBaseVersion] = useState(page?.version ?? 0);
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [conflict, setConflict] = useState<Page | null>(null);

  const [uploads, setUploads] = useState(0);
  const uploading = uploads > 0;
  const textarea = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // Puts a placeholder at the cursor for each image, then swaps in the real
  // link when its upload finishes, so you can keep typing meanwhile.
  const addImages = (files: File[]) => {
    if (!files.length) return;
    setError(null);
    const items = files.map((file) => {
      const alt = file.name.replace(/\.[^.]*$/, '').replace(/[[\]\\\n]/g, ' ').trim() || 'image';
      return { file, alt, placeholder: `![Uploading ${alt}…](#${crypto.randomUUID()})` };
    });
    const inserted = items.map((i) => i.placeholder).join('\n\n');
    const start = textarea.current?.selectionStart ?? body.length;
    const end = textarea.current?.selectionEnd ?? start;
    setBody((b) => b.slice(0, start) + inserted + b.slice(end));
    setUploads((n) => n + items.length);

    items.forEach(async ({ file, alt, placeholder }) => {
      let markdown = '';
      try {
        if (!(file.type in IMAGE_TYPES)) throw new ApiError(415, UNSUPPORTED_IMAGE);
        if (file.size > MAX_IMAGE_BYTES) throw new ApiError(413, IMAGE_TOO_BIG);
        markdown = `![${alt}](${(await api.uploadImage(file)).url})`;
      } catch (e) {
        setError(e);
      }
      setBody((b) => b.replace(placeholder, () => markdown));
      setUploads((n) => n - 1);
    });
  };

  const dirty = page ? title !== page.title || body !== page.body : body.trim() !== '';

  // Warn before closing the tab with unsaved changes.
  useEffect(() => {
    if (!dirty || saving) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty, saving]);

  const save = useCallback(async () => {
    if (saving || uploading || !title.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await api.savePage(slug, { title, body, baseVersion });
      await refreshPages();
      navigate(`/house/wiki/${slug}`);
    } catch (e) {
      if (e instanceof ConflictError && e.current) {
        setConflict(e.current);
      } else if (e instanceof ConflictError) {
        setBaseVersion(0);
        setError(new Error('Someone deleted this page while you were editing. Save again to bring it back with your text.'));
      } else {
        setError(e);
      }
      setSaving(false);
    }
  }, [saving, uploading, title, body, baseVersion, slug, refreshPages, navigate]);

  // Cmd/Ctrl+S saves.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save]);

  const cancel = () => {
    if (dirty && !window.confirm('Discard your changes?')) return;
    if (page) navigate(`/house/wiki/${slug}`);
    else navigate(-1);
  };

  return (
    <div className={styles.editor}>
      <div className={styles.pageHeader}>
        <h1 className={styles.editorHeading}>{page ? 'Editing' : 'New page'}</h1>
        <div className={styles.actions}>
          <button className="btn" onClick={cancel} disabled={saving}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={save} disabled={saving || uploading || !title.trim() || !!conflict}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>

      {conflict !== null && (
        <ConflictNotice
          current={conflict}
          onKeepMine={() => {
            setBaseVersion(conflict.version);
            setConflict(null);
          }}
          onTakeTheirs={() => {
            setTitle(conflict.title);
            setBody(conflict.body);
            setBaseVersion(conflict.version);
            setConflict(null);
          }}
        />
      )}
      {error !== null && <ErrorNotice error={error} />}

      <input
        className={`input ${styles.titleInput}`}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Page title"
        aria-label="Page title"
      />

      <div className={styles.tabs} role="tablist">
        <button role="tab" aria-selected={tab === 'write'} onClick={() => setTab('write')}>
          Write
        </button>
        <button role="tab" aria-selected={tab === 'preview'} onClick={() => setTab('preview')}>
          Preview
        </button>
      </div>

      <div className={styles.imageTools}>
        <button className="btn" onClick={() => fileInput.current?.click()} disabled={saving}>
          Add image
        </button>
        <span className="muted" role="status">
          {uploading ? 'Uploading…' : 'or paste or drop one into the text'}
        </span>
        <input
          ref={fileInput}
          type="file"
          accept={Object.keys(IMAGE_TYPES).join(',')}
          multiple
          hidden
          onChange={(e) => {
            addImages(Array.from(e.target.files ?? []));
            e.target.value = ''; // so the same file can be picked again
          }}
        />
      </div>

      <div className={styles.panes} data-tab={tab}>
        <textarea
          ref={textarea}
          className={styles.textarea}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onPaste={(e) => {
            // Spreadsheets and the like put a picture next to the text; prefer the text.
            if (e.clipboardData.types.includes('text/plain')) return;
            const files = Array.from(e.clipboardData.files);
            if (!files.length) return;
            e.preventDefault();
            addImages(files);
          }}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes('Files')) e.preventDefault();
          }}
          onDrop={(e) => {
            const files = Array.from(e.dataTransfer.files);
            if (!files.length) return;
            e.preventDefault();
            addImages(files);
          }}
          placeholder={'Write in Markdown. Link to other pages with [[Page Name]].'}
          aria-label="Page text"
          autoFocus
          spellCheck
        />
        <div className={styles.preview}>
          {body.trim() ? <Markdown source={body} /> : <p className="muted">Nothing to preview yet.</p>}
        </div>
      </div>

      <p className={styles.help}>
        <b>**bold**</b> · <i>*italic*</i> · <code># Heading</code> · <code>- list</code> ·{' '}
        <code>- [ ] checkbox</code> · <code>[[Page Name]]</code> · <code>[[Page Name|label]]</code> ·{' '}
        <code>[text](https://…)</code> · <kbd>⌘S</kbd> to save
      </p>
    </div>
  );
}

function ConflictNotice({
  current,
  onKeepMine,
  onTakeTheirs,
}: {
  current: Page;
  onKeepMine: () => void;
  onTakeTheirs: () => void;
}) {
  return (
    <div className={`notice notice-danger ${styles.conflict}`}>
      <p style={{ marginTop: 0 }}>
        <b>{who(current.updatedBy)}</b> saved this page while you were editing. Their version is
        below. Copy anything you need from it into yours, then choose:
      </p>
      <pre className={styles.conflictText}>{current.body}</pre>
      <div className={styles.actions}>
        <button className="btn" onClick={onTakeTheirs}>
          Discard mine, edit theirs
        </button>
        <button className="btn btn-primary" onClick={onKeepMine}>
          Keep editing mine (replaces theirs on save)
        </button>
      </div>
    </div>
  );
}
