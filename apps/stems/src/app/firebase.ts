import { initializeApp, FirebaseApp } from 'firebase/app'
import {
  connectAuthEmulator,
  getAuth,
  onAuthStateChanged,
  signInAnonymously,
  Auth,
  User,
} from 'firebase/auth'
import {
  connectFirestoreEmulator,
  getFirestore,
  Firestore,
} from 'firebase/firestore'

// Firebase web config is a public client identifier, not a secret.
// Access is governed by apps/stems/firestore.rules. See apps/stems/README.md.
const productionConfig = {
  apiKey: 'AIzaSyCRY1h7t_JmmCw9x1EZHiPSouS_KLQwgBg',
  authDomain: 'evanlynch-stems-973a0.firebaseapp.com',
  projectId: 'evanlynch-stems-973a0',
  storageBucket: 'evanlynch-stems-973a0.firebasestorage.app',
  messagingSenderId: '26808861934',
  appId: '1:26808861934:web:21ea39c368fa875a515fff',
}

/**
 * In development we talk to the local Firebase emulators (`npx nx emulators stems`).
 * A "demo-" project id needs no real project; the emulators accept any API key.
 */
export const usingEmulators = process.env['NODE_ENV'] !== 'production'

const EMULATOR_HOST = '127.0.0.1'
const AUTH_EMULATOR_PORT = 9099
const FIRESTORE_EMULATOR_PORT = 8080

const firebaseConfig = usingEmulators
  ? {
      apiKey: 'demo-key',
      authDomain: 'demo-stems.firebaseapp.com',
      projectId: 'demo-stems',
    }
  : productionConfig

export const isFirebaseConfigured = firebaseConfig.projectId !== ''

let app: FirebaseApp | undefined
let db: Firestore | undefined
let auth: Auth | undefined

const init = () => {
  if (!isFirebaseConfigured || app) return
  app = initializeApp(firebaseConfig)
  db = getFirestore(app)
  auth = getAuth(app)
  if (usingEmulators) {
    connectFirestoreEmulator(db, EMULATOR_HOST, FIRESTORE_EMULATOR_PORT)
    connectAuthEmulator(auth, `http://${EMULATOR_HOST}:${AUTH_EMULATOR_PORT}`, {
      disableWarnings: true,
    })
  }
}

export const getDb = (): Firestore | undefined => {
  init()
  return db
}

/** Signs in anonymously (once) and reports the current user. */
export const watchUser = (
  cb: (user: User | null) => void,
  onError: (message: string) => void
) => {
  init()
  if (!auth) {
    cb(null)
    return () => undefined
  }
  const a = auth
  return onAuthStateChanged(a, (user) => {
    if (!user) {
      signInAnonymously(a).catch((e) => {
        console.error('Anonymous sign-in failed', e)
        onError(
          usingEmulators
            ? 'Could not reach the Firebase emulators. Run `npx nx emulators stems`.'
            : `Sign-in failed: ${e.message}`
        )
      })
    }
    cb(user)
  })
}
