import { FormEvent, useEffect, useRef, useState } from 'react'
import { StemInfo } from './audio/engine'
import { useEngine } from './engine-context'
import { formatTime } from './format'
import { Comment, NewComment } from './use-comments'
import styles from './app.module.css'

export interface Draft {
  t: number
  stemId: string | null
}

const Composer = ({
  placeholder,
  onSubmit,
  onCancel,
  autoFocus,
}: {
  placeholder: string
  onSubmit: (text: string) => Promise<void>
  onCancel?: () => void
  autoFocus?: boolean
}) => {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    setBusy(true)
    try {
      await onSubmit(text)
      setText('')
    } catch (err) {
      console.error(err)
      alert('Could not post comment.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className={styles.composer} onSubmit={submit}>
      <textarea
        autoFocus={autoFocus}
        value={text}
        placeholder={placeholder}
        maxLength={2000}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit(e)
          if (e.key === 'Escape') onCancel?.()
        }}
      />
      <div className={styles.composerButtons}>
        {onCancel && (
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={busy || !text.trim()}
          className={styles.primary}
        >
          Post
        </button>
      </div>
    </form>
  )
}

const CommentBody = ({
  c,
  uid,
  onDelete,
}: {
  c: Comment
  uid: string | null
  onDelete: (id: string) => void
}) => (
  <div className={styles.commentBody}>
    <div className={styles.commentMeta}>
      <strong>{c.authorName}</strong>
      {c.createdAt && <span>{c.createdAt.toLocaleDateString()}</span>}
      {c.authorUid === uid && (
        <button
          className={styles.linkButton}
          onClick={() => {
            if (window.confirm('Delete this comment?')) onDelete(c.id)
          }}
        >
          delete
        </button>
      )}
    </div>
    <div className={styles.commentText}>{c.text}</div>
  </div>
)

export const CommentsPanel = ({
  stems,
  comments,
  uid,
  enabled,
  error,
  draft,
  selectedId,
  name,
  onNameChange,
  onSelect,
  onDraftCancel,
  onAdd,
  onDelete,
}: {
  stems: StemInfo[]
  comments: Comment[]
  uid: string | null
  enabled: boolean
  error: string | null
  draft: Draft | null
  selectedId: string | null
  name: string
  onNameChange: (name: string) => void
  onSelect: (c: Comment) => void
  onDraftCancel: () => void
  onAdd: (c: NewComment) => Promise<void>
  onDelete: (id: string) => void
}) => {
  const engine = useEngine()
  const [replyTo, setReplyTo] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const stemName = (id: string | null) =>
    id === null ? 'Song' : stems.find((s) => s.id === id)?.name ?? id
  const stemColor = (id: string | null) =>
    id === null ? undefined : stems.find((s) => s.id === id)?.color

  const roots = comments.filter((c) => c.parentId === null)
  const replies = (id: string) =>
    comments
      .filter((c) => c.parentId === id)
      .sort(
        (a, b) =>
          (a.createdAt?.getTime() ?? Infinity) -
          (b.createdAt?.getTime() ?? Infinity)
      )

  useEffect(() => {
    if (!selectedId) return
    listRef.current
      ?.querySelector(`[data-comment-id="${selectedId}"]`)
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [selectedId])

  return (
    <aside className={styles.panel}>
      <div className={styles.panelHeader}>
        <h2>Conversation</h2>
        <span className={styles.count}>{roots.length}</span>
      </div>
      <label className={styles.nameField}>
        Your name
        <input
          value={name}
          maxLength={60}
          placeholder="Anonymous"
          onChange={(e) => onNameChange(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
        />
      </label>
      {error && <div className={styles.error}>{error}</div>}
      {draft && enabled && (
        <div className={styles.draft}>
          <div className={styles.draftLabel}>
            New comment at <strong>{formatTime(draft.t)}</strong> on{' '}
            <strong>{stemName(draft.stemId)}</strong>
          </div>
          <Composer
            autoFocus
            placeholder="Say something about this moment…"
            onCancel={onDraftCancel}
            onSubmit={async (text) => {
              await onAdd({
                t: draft.t,
                stemId: draft.stemId,
                parentId: null,
                text,
              })
              onDraftCancel()
            }}
          />
        </div>
      )}
      {!draft && enabled && (
        <div className={styles.hint}>
          Click a comment lane (or press <kbd>C</kbd>) to comment at a moment.
        </div>
      )}
      <div className={styles.commentList} ref={listRef}>
        {roots.map((c) => (
          <div
            key={c.id}
            data-comment-id={c.id}
            className={`${styles.thread} ${
              c.id === selectedId ? styles.threadSelected : ''
            }`}
          >
            <div className={styles.threadHeader}>
              <button
                className={styles.timeChip}
                onClick={() => {
                  engine.seek(c.t)
                  onSelect(c)
                }}
              >
                {formatTime(c.t)}
              </button>
              <span
                className={styles.stemTag}
                style={{ borderColor: stemColor(c.stemId) }}
              >
                {stemName(c.stemId)}
              </span>
            </div>
            <CommentBody c={c} uid={uid} onDelete={onDelete} />
            {replies(c.id).map((r) => (
              <div key={r.id} className={styles.reply}>
                <CommentBody c={r} uid={uid} onDelete={onDelete} />
              </div>
            ))}
            {enabled &&
              (replyTo === c.id ? (
                <Composer
                  autoFocus
                  placeholder="Reply…"
                  onCancel={() => setReplyTo(null)}
                  onSubmit={async (text) => {
                    await onAdd({
                      t: c.t,
                      stemId: c.stemId,
                      parentId: c.id,
                      text,
                    })
                    setReplyTo(null)
                  }}
                />
              ) : (
                <button
                  className={styles.linkButton}
                  onClick={() => setReplyTo(c.id)}
                >
                  reply
                </button>
              ))}
          </div>
        ))}
      </div>
    </aside>
  )
}
