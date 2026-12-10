import { useCallback, useEffect, useState } from 'react'
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore'
import { getDb, isFirebaseConfigured, watchUser } from './firebase'

export interface Comment {
  id: string
  t: number
  stemId: string | null
  parentId: string | null
  text: string
  authorUid: string
  authorName: string
  createdAt: Date | null
}

export interface NewComment {
  t: number
  stemId: string | null
  parentId: string | null
  text: string
}

const NAME_KEY = 'stems:displayName'

export const useDisplayName = () => {
  const [name, setNameState] = useState<string>(() => {
    try {
      return window.localStorage.getItem(NAME_KEY) ?? ''
    } catch {
      return ''
    }
  })
  const setName = useCallback((n: string) => {
    setNameState(n)
    try {
      window.localStorage.setItem(NAME_KEY, n)
    } catch {
      // ignore
    }
  }, [])
  return [name, setName] as const
}

export const useComments = (songId: string, authorName: string) => {
  const [comments, setComments] = useState<Comment[]>([])
  const [uid, setUid] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(
    isFirebaseConfigured
      ? null
      : 'Comments are disabled: Firebase is not configured.'
  )

  useEffect(
    () =>
      watchUser(
        (u) => {
          setUid(u?.uid ?? null)
          if (u) setError(null)
        },
        (message) => setError(message)
      ),
    []
  )

  useEffect(() => {
    const db = getDb()
    if (!db) return
    const q = query(collection(db, 'songs', songId, 'comments'), orderBy('t'))
    return onSnapshot(
      q,
      (snap) => {
        setComments(
          snap.docs.map((d) => {
            const data = d.data()
            return {
              id: d.id,
              t: data['t'],
              stemId: data['stemId'] ?? null,
              parentId: data['parentId'] ?? null,
              text: data['text'],
              authorUid: data['authorUid'],
              authorName: data['authorName'],
              createdAt:
                (data['createdAt'] as Timestamp | null)?.toDate() ?? null,
            }
          })
        )
        setError(null)
      },
      (e) => setError(e.message)
    )
  }, [songId])

  const add = useCallback(
    async (c: NewComment) => {
      const db = getDb()
      if (!db || !uid) throw new Error('Not signed in')
      await addDoc(collection(db, 'songs', songId, 'comments'), {
        ...c,
        text: c.text.trim(),
        authorUid: uid,
        authorName: authorName.trim() || 'Anonymous',
        createdAt: serverTimestamp(),
      })
    },
    [songId, uid, authorName]
  )

  const remove = useCallback(
    async (id: string) => {
      const db = getDb()
      if (!db) return
      await deleteDoc(doc(db, 'songs', songId, 'comments', id))
    },
    [songId]
  )

  return {
    comments,
    uid,
    add,
    remove,
    error,
    enabled: isFirebaseConfigured && !!uid,
  }
}
