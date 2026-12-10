# Stems

A small, static stem player for one song: stems play in sync with waveforms, there is a per-stem mixer (volume, pan, mute, solo, meters), and timestamped comments are shared through Firebase Firestore.

- Run locally: `npx nx emulators stems` (Firebase emulators) together with `npx nx serve stems`, then open http://localhost:4200
- Build: `npx nx build stems --configuration=production`, output in `dist/apps/stems`
- Deploy: `npx nx run stems:deploy` copies the build to `deployment/eflynch.github.io/stems` and pushes it, so it appears at https://evanlyn.ch/stems/

## Replacing the stems

Put the audio files in `src/assets/stems/` and list them in `src/assets/stems/song.json`:

```json
{
  "id": "song-1",
  "title": "My Song",
  "stems": [{ "id": "drums", "name": "Drums", "file": "drums.m4a", "color": "#e0794c" }]
}
```

- Export every stem from the same start point (bar 1) so they line up.
- Use compressed audio. GitHub Pages limits files to 100MB and repos to about 1GB, and every stem is downloaded in full before playback starts. For example:
  `ffmpeg -i drums.wav -c:a aac -b:a 192k drums.m4a`
- Comments are stored under `songs/{id}`. If you change `id`, the new song starts with no comments.

The placeholder `drums`, `bass` and `keys` files are test tones generated with ffmpeg.

## Local development with the Firebase emulators

Dev builds (`nx serve`) always talk to the local Auth and Firestore emulators under the `demo-stems` project ID. That needs no Firebase account or config. Production builds use the real config in `src/app/firebase.ts`.

- `npx nx emulators stems` starts the emulators. It needs Java 11 or newer and uses Homebrew's OpenJDK if `java` isn't on your PATH.
- The emulators load `firestore.rules` and reload them when the file changes, so the rules are enforced locally.
- The Emulator UI at http://127.0.0.1:4000 lets you browse and edit comments and anonymous users.
- Data is saved to `apps/stems/.emulator-data/` (gitignored) when the emulators stop, and loaded again the next time they start.
- To test as several people, open the app in different browsers or private windows. Each one gets its own anonymous user.

## Firebase setup for production (one time)

1. Create a project at https://console.firebase.google.com. Analytics is not needed.
2. **Build → Authentication → Sign-in method:** enable **Anonymous**.
3. **Authentication → Settings → Authorized domains:** add `evanlyn.ch`. `localhost` is already there.
4. **Build → Firestore Database:** create a database in production mode.
5. **Firestore → Rules:** paste in `apps/stems/firestore.rules` and publish. With the Firebase CLI you can instead run `firebase deploy --only firestore:rules`.
6. **Project settings → Your apps → Web app:** register an app, then copy its config into `firebaseConfig` in `src/app/firebase.ts`.

The web config is a public identifier, not a secret, so committing it is fine. Access is controlled by the rules:

- Anyone can read comments.
- Signed-in (anonymous) users can create comments under their own UID.
- Only the author can delete a comment, and comments cannot be edited.

Until the config is filled in, the app works without comments and shows a notice in the panel.
